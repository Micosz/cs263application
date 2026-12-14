import { and, asc, desc, eq, gt, isNull, lt, ne, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DbOrTx } from "@/db";
import {
  assets,
  notifications,
  reviewRounds,
  reviews,
  rooms,
  users,
  type NotificationStatus,
  type ReviewRound,
  type RoundNotificationKind,
  type User,
} from "@/db/schema";
import { fromBangkokInput } from "@/lib/bangkok-time";
import { Errors } from "@/lib/errors";
import { fmtDateTime } from "@/lib/format";
import { logAdminAction } from "./audit";
import { assertAdmin } from "./permissions";

/*
 * หน้าแอดมิน: รอบทบทวน (เพิ่ม/แก้ไข/ลบรอบที่ยังไม่เริ่ม) และความคืบหน้าของแต่ละรอบ
 * ช่วงเวลาของรอบเป็นแบบครึ่งเปิด [startsAt, endsAt): เปิดตั้งแต่ startsAt และปิดเมื่อถึง endsAt
 * (getActiveRound ใน queries.ts ใช้กติกาเดียวกัน และฐานข้อมูลกันรอบซ้อนด้วย exclusion constraint)
 * ทุกฟังก์ชันที่รับผู้ดูแลระบบตรวจสิทธิ์เองเสมอ และการเปลี่ยนแปลงบันทึกลง admin_audit_log ใน transaction เดียวกัน
 */

/**
 * เงื่อนไขเดียวของทั้งระบบว่าครุภัณฑ์ชิ้นไหน "ต้องทบทวน" (ใช้กับตาราง assets)
 * ใช้นับความคืบหน้าของรอบและเลือกผู้รับแจ้งเตือนรอบทบทวน
 * นับเฉพาะชิ้นที่ยังไม่จำหน่ายออก (disposed_at เป็น null) ตรงกับ notDisposed() ใน queries.ts ที่ใช้กับรายการของผู้ใช้
 */
export function reviewableAssets(): SQL {
  return isNull(assets.disposedAt);
}

export type RoundStatus = "upcoming" | "current" | "past";
export const ROUND_STATUS_LABELS: Record<RoundStatus, string> = {
  upcoming: "ยังไม่เริ่ม",
  current: "เปิดอยู่",
  past: "ปิดแล้ว",
};

export function roundStatus(r: Pick<ReviewRound, "startsAt" | "endsAt">, now = new Date()): RoundStatus {
  if (now < r.startsAt) return "upcoming";
  if (now < r.endsAt) return "current";
  return "past";
}

export const roundLabel = (r: Pick<ReviewRound, "name">) => r.name;

/* ---------------------------- ข้อมูลเข้า ---------------------------- */

const bangkokDateTime = (what: string) =>
  z.string({ error: `เลือก${what}` }).transform((s, ctx) => {
    if (!s.trim()) {
      ctx.addIssue({ code: "custom", message: `เลือก${what}` });
      return z.NEVER;
    }
    const d = fromBangkokInput(s);
    if (!d) {
      ctx.addIssue({ code: "custom", message: `${what}ไม่ถูกต้อง` });
      return z.NEVER;
    }
    return d;
  });

/** ชื่อรอบ + วันเวลาเริ่ม/ปิดรอบ ในรูปแบบช่อง datetime-local ตามเวลาไทย เช่น "2026-12-01T08:00" */
export const roundInput = z
  .object({
    name: z
      .string({ error: "กรอกชื่อรอบ" })
      .trim()
      .min(1, "กรอกชื่อรอบ")
      .max(100, "ชื่อรอบยาวได้ไม่เกิน 100 ตัวอักษร"),
    startsAt: bangkokDateTime("วันเวลาเริ่ม"),
    endsAt: bangkokDateTime("วันเวลาปิดรอบ"),
  })
  .refine((v) => v.endsAt > v.startsAt, { message: "วันเวลาปิดรอบต้องอยู่หลังวันเวลาเริ่ม", path: ["endsAt"] });
export type RoundInput = z.infer<typeof roundInput>;

const roundNotFound = () => Errors.notFound("ไม่พบรอบทบทวนนี้");

/** รหัสรอบจาก URL (ตัวเลขบวกเท่านั้น) */
export function parseRoundId(id: unknown): number {
  const s = String(id ?? "");
  if (!/^\d{1,9}$/.test(s) || Number(s) <= 0) throw roundNotFound();
  return Number(s);
}

const overlapError = (o?: Pick<ReviewRound, "name" | "startsAt" | "endsAt">) =>
  Errors.conflict(
    "round_overlap",
    o
      ? `ช่วงเวลานี้ซ้อนกับ “${o.name}” (${fmtDateTime(o.startsAt)} ถึง ${fmtDateTime(o.endsAt)}) ปรับวันเวลาไม่ให้ทับกัน`
      : "ช่วงเวลานี้ซ้อนกับรอบทบทวนอื่น ปรับวันเวลาไม่ให้ทับกัน",
  );

/** exclusion constraint ของ PostgreSQL (drizzle ห่อ error ไว้ใน cause) */
function isExclusionViolation(e: unknown, constraint: string): boolean {
  let cur: unknown = e;
  for (let i = 0; i < 4 && cur; i++) {
    const err = cur as { code?: string; constraint?: string; cause?: unknown };
    if (err.code === "23P01") return err.constraint === constraint;
    cur = err.cause;
  }
  return false;
}

/** รอบแรกที่ช่วงเวลาทับ [startsAt, endsAt) (ไม่นับรอบ exceptId) */
async function findOverlap(db: DbOrTx, startsAt: Date, endsAt: Date, exceptId?: number) {
  const [o] = await db
    .select()
    .from(reviewRounds)
    .where(
      and(
        lt(reviewRounds.startsAt, endsAt),
        gt(reviewRounds.endsAt, startsAt),
        exceptId ? ne(reviewRounds.id, exceptId) : undefined,
      ),
    )
    .orderBy(asc(reviewRounds.startsAt))
    .limit(1);
  return o ?? null;
}

/**
 * ตรวจซ้อนล่วงหน้าเพื่อบอกชื่อรอบที่ชน ส่วนคำขอที่มาพร้อมกันจะถูกกันด้วย constraint review_rounds_no_overlap
 * แล้วแปลงเป็นข้อความเดียวกัน (409)
 */
async function withOverlapGuard<T>(input: RoundInput, exceptId: number | undefined, fn: () => Promise<T>) {
  try {
    return await fn();
  } catch (e) {
    if (isExclusionViolation(e, "review_rounds_no_overlap")) {
      throw overlapError((await findOverlap(getDb(), input.startsAt, input.endsAt, exceptId)) ?? undefined);
    }
    throw e;
  }
}

/* ---------------------------- อ่าน ---------------------------- */

/** จำนวนครุภัณฑ์ที่ต้องทบทวนทั้งหมดตอนนี้ */
async function countReviewable() {
  const [r] = await getDb().select({ n: sql<number>`count(*)::int` }).from(assets).where(reviewableAssets());
  return r?.n ?? 0;
}

/** รอบทั้งหมด (ใหม่สุดก่อน) พร้อมจำนวนที่ทบทวนแล้วในแต่ละรอบ */
export async function listRoundsForAdmin(admin: User, now = new Date()) {
  assertAdmin(admin);
  const db = getDb();
  const reviewed = db
    .select({ roundId: reviews.roundId, n: sql<number>`count(*)::int`.as("n") })
    .from(reviews)
    .innerJoin(assets, eq(assets.id, reviews.assetId))
    .where(reviewableAssets())
    .groupBy(reviews.roundId)
    .as("rv");
  const [rows, total] = await Promise.all([
    db
      .select({ round: reviewRounds, reviewed: sql<number>`coalesce(${reviewed.n}, 0)::int` })
      .from(reviewRounds)
      .leftJoin(reviewed, eq(reviewed.roundId, reviewRounds.id))
      .orderBy(desc(reviewRounds.startsAt)),
    countReviewable(),
  ]);
  return {
    total,
    rounds: rows.map((r) => ({ ...r.round, reviewed: r.reviewed, status: roundStatus(r.round, now) })),
  };
}

export type AdminRoundRow = Awaited<ReturnType<typeof listRoundsForAdmin>>["rounds"][number];

async function roundStats(db: DbOrTx, roundId: number) {
  const [[r], [n]] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int`, lastAt: sql<string | null>`max(${reviews.updatedAt})` })
      .from(reviews)
      .where(eq(reviews.roundId, roundId)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(eq(notifications.roundId, roundId)),
  ]);
  return {
    reviewCount: r.count,
    lastReviewAt: r.lastAt ? new Date(r.lastAt) : null,
    notificationCount: n.count,
  };
}

export async function getRoundForAdmin(admin: User, id: unknown, now = new Date()) {
  assertAdmin(admin);
  const roundId = parseRoundId(id);
  const [round] = await getDb().select().from(reviewRounds).where(eq(reviewRounds.id, roundId));
  if (!round) throw roundNotFound();
  const stats = await roundStats(getDb(), round.id);
  const status = roundStatus(round, now);
  return {
    ...round,
    ...stats,
    status,
    /** เปลี่ยนวันเวลาเริ่มไม่ได้เมื่อรอบเริ่มแล้วหรือมีผลทบทวนแล้ว */
    startLocked: status !== "upcoming" || stats.reviewCount > 0,
    canDelete: status === "upcoming" && stats.reviewCount === 0 && stats.notificationCount === 0,
  };
}

export type AdminRound = Awaited<ReturnType<typeof getRoundForAdmin>>;

/**
 * ความคืบหน้าของรอบ: ทบทวนแล้ว/เหลือ ทั้งหมด แยกตามผู้รับผิดชอบ และแยกตามห้อง
 * นับจากครุภัณฑ์ที่ต้องทบทวนตอนนี้ (reviewableAssets) โดยใช้ผู้รับผิดชอบและห้องปัจจุบันของแต่ละชิ้น
 */
export async function getRoundProgress(admin: User, id: unknown) {
  assertAdmin(admin);
  const roundId = parseRoundId(id);
  const db = getDb();
  const reviewed = and(eq(reviews.assetId, assets.id), eq(reviews.roundId, roundId));
  const total = sql<number>`count(*)::int`;
  const done = sql<number>`count(${reviews.id})::int`;
  const remainingDesc = sql`count(*) - count(${reviews.id}) desc`;
  const [[overall], byCustodian, byRoom] = await Promise.all([
    db
      .select({
        total,
        reviewed: done,
        ok: sql<number>`count(*) filter (where ${reviews.result} = 'ok')::int`,
        broken: sql<number>`count(*) filter (where ${reviews.result} = 'broken')::int`,
        missing: sql<number>`count(*) filter (where ${reviews.result} = 'missing')::int`,
      })
      .from(assets)
      .leftJoin(reviews, reviewed)
      .where(reviewableAssets()),
    db
      .select({
        id: users.id,
        fullName: users.fullName,
        username: users.username,
        avatarBg: users.avatarBg,
        avatarFg: users.avatarFg,
        active: users.active,
        hasLine: sql<boolean>`${users.lineUserId} is not null`,
        notifyReview: users.notifyReview,
        total,
        reviewed: done,
      })
      .from(assets)
      .innerJoin(users, eq(users.id, assets.custodianId))
      .leftJoin(reviews, reviewed)
      .where(reviewableAssets())
      .groupBy(users.id)
      .orderBy(remainingDesc, asc(users.fullName)),
    db
      .select({ id: rooms.id, code: rooms.code, name: rooms.name, total, reviewed: done })
      .from(assets)
      .innerJoin(rooms, eq(rooms.id, assets.roomId))
      .leftJoin(reviews, reviewed)
      .where(reviewableAssets())
      .groupBy(rooms.id)
      .orderBy(remainingDesc, asc(rooms.code)),
  ]);
  return { overall, byCustodian, byRoom };
}

export type RoundProgress = Awaited<ReturnType<typeof getRoundProgress>>;

const STATUS_ORDER: Record<NotificationStatus, number> = { failed: 0, pending: 1, skipped: 2, sent: 3 };

/** ผลการส่งแจ้งเตือนของรอบ (รายการ + สรุปตามประเภทและสถานะ) */
export async function listRoundNotifications(admin: User, id: unknown) {
  assertAdmin(admin);
  const roundId = parseRoundId(id);
  const rows = await getDb()
    .select({
      id: notifications.id,
      kind: notifications.kind,
      status: notifications.status,
      error: notifications.error,
      httpStatus: notifications.httpStatus,
      attempts: notifications.attempts,
      createdAt: notifications.createdAt,
      sentAt: notifications.sentAt,
      recipient: {
        id: users.id,
        fullName: users.fullName,
        username: users.username,
        avatarBg: users.avatarBg,
        avatarFg: users.avatarFg,
      },
    })
    .from(notifications)
    .innerJoin(users, eq(users.id, notifications.recipientId))
    .where(eq(notifications.roundId, roundId))
    .orderBy(asc(notifications.kind), asc(users.fullName));
  rows.sort((a, b) => a.kind.localeCompare(b.kind) || STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
  const empty = (): Record<NotificationStatus, number> => ({ pending: 0, sent: 0, failed: 0, skipped: 0 });
  const summary = { review_round_opened: empty(), review_round_reminder: empty() } as Record<
    RoundNotificationKind,
    Record<NotificationStatus, number>
  >;
  for (const r of rows) {
    if (r.kind === "review_round_opened" || r.kind === "review_round_reminder") summary[r.kind][r.status]++;
  }
  return { rows, summary };
}

export type RoundNotificationRow = Awaited<ReturnType<typeof listRoundNotifications>>["rows"][number];

/* ---------------------------- เขียน ---------------------------- */

const roundTarget = (r: Pick<ReviewRound, "id" | "name">) => ({ type: "review_round", id: r.id, label: roundLabel(r) });

/**
 * เพิ่มรอบทบทวน (ตั้งล่วงหน้าได้ หรือเริ่มย้อนหลังได้ — ถ้าเริ่มแล้ว แจ้งเตือนเปิดรอบจะส่งเมื่อกดปุ่มในหน้ารอบ
 * หรือเมื่องานอัตโนมัติรันครั้งถัดไป)
 */
export async function createRound(admin: User, raw: unknown) {
  assertAdmin(admin);
  const input = roundInput.parse(raw);
  return withOverlapGuard(input, undefined, () =>
    getDb().transaction(async (tx) => {
      const o = await findOverlap(tx, input.startsAt, input.endsAt);
      if (o) throw overlapError(o);
      const [r] = await tx.insert(reviewRounds).values(input).returning();
      await logAdminAction(tx, admin, "round.create", roundTarget(r), {
        startsAt: fmtDateTime(r.startsAt),
        endsAt: fmtDateTime(r.endsAt),
      });
      return { id: r.id };
    }),
  );
}

/**
 * แก้ไขรอบ
 * - ชื่อและวันเวลาปิดรอบแก้ได้เสมอ (ขยายรอบ หรือปิดรอบก่อนกำหนด) แต่ปิดรอบก่อนผลทบทวนล่าสุดของรอบไม่ได้
 *   เพื่อไม่ให้มีผลทบทวนอยู่นอกช่วงเวลาของรอบ
 * - วันเวลาเริ่มแก้ได้เฉพาะรอบที่ยังไม่เริ่มและยังไม่มีผลทบทวน เพราะเมื่อรอบเริ่มแล้ว ผู้ใช้อาจบันทึกผลและได้รับ
 *   แจ้งเตือนเปิดรอบไปแล้ว การเลื่อนวันเริ่มจะทำให้ผลและแจ้งเตือนเหล่านั้นไม่ตรงกับช่วงเวลาของรอบ
 */
export async function updateRound(admin: User, id: unknown, raw: unknown, now = new Date()) {
  assertAdmin(admin);
  const roundId = parseRoundId(id);
  const input = roundInput.parse(raw);
  return withOverlapGuard(input, roundId, () =>
    getDb().transaction(async (tx) => {
      const [round] = await tx.select().from(reviewRounds).where(eq(reviewRounds.id, roundId)).for("update");
      if (!round) throw roundNotFound();
      const stats = await roundStats(tx, round.id);
      const startChanged = input.startsAt.getTime() !== round.startsAt.getTime();
      const endChanged = input.endsAt.getTime() !== round.endsAt.getTime();
      if (startChanged && (round.startsAt <= now || stats.reviewCount > 0)) {
        throw Errors.conflict(
          "start_locked",
          "รอบนี้เริ่มแล้ว เปลี่ยนวันเวลาเริ่มไม่ได้ (มีผลทบทวนหรือแจ้งเตือนผูกกับรอบนี้แล้ว) ถ้าต้องการปิดรอบก่อนกำหนดให้แก้วันเวลาปิดรอบ",
        );
      }
      if (endChanged && stats.lastReviewAt && input.endsAt <= stats.lastReviewAt) {
        throw Errors.conflict(
          "end_before_reviews",
          `รอบนี้มีผลทบทวนบันทึกล่าสุดเมื่อ ${fmtDateTime(stats.lastReviewAt)} ตั้งวันเวลาปิดรอบก่อนหน้านั้นไม่ได้`,
        );
      }
      const changes: Record<string, { from: string; to: string }> = {};
      if (input.name !== round.name) changes.name = { from: round.name, to: input.name };
      if (startChanged) changes.startsAt = { from: fmtDateTime(round.startsAt), to: fmtDateTime(input.startsAt) };
      if (endChanged) changes.endsAt = { from: fmtDateTime(round.endsAt), to: fmtDateTime(input.endsAt) };
      if (!Object.keys(changes).length) return { id: round.id, changed: false };

      const o = await findOverlap(tx, input.startsAt, input.endsAt, round.id);
      if (o) throw overlapError(o);
      const [r] = await tx.update(reviewRounds).set(input).where(eq(reviewRounds.id, round.id)).returning();
      await logAdminAction(tx, admin, "round.update", roundTarget(r), { changes });
      return { id: r.id, changed: true };
    }),
  );
}

/** ลบได้เฉพาะรอบที่ยังไม่เริ่ม ยังไม่มีผลทบทวนและยังไม่มีแจ้งเตือน (รอบอื่นเก็บไว้เป็นประวัติ) */
export async function deleteRound(admin: User, id: unknown, now = new Date()) {
  assertAdmin(admin);
  const roundId = parseRoundId(id);
  return getDb().transaction(async (tx) => {
    const [round] = await tx.select().from(reviewRounds).where(eq(reviewRounds.id, roundId)).for("update");
    if (!round) throw roundNotFound();
    if (round.startsAt <= now) {
      throw Errors.conflict("round_started", "ลบได้เฉพาะรอบที่ยังไม่เริ่ม รอบที่เริ่มแล้วเก็บไว้เป็นประวัติ (ปิดรอบก่อนกำหนดได้โดยแก้วันเวลาปิดรอบ)");
    }
    const stats = await roundStats(tx, round.id);
    if (stats.reviewCount > 0 || stats.notificationCount > 0) {
      throw Errors.conflict("round_in_use", "รอบนี้มีผลทบทวนหรือแจ้งเตือนแล้ว ลบไม่ได้");
    }
    await tx.delete(reviewRounds).where(eq(reviewRounds.id, round.id));
    await logAdminAction(tx, admin, "round.delete", roundTarget(round), {
      startsAt: fmtDateTime(round.startsAt),
      endsAt: fmtDateTime(round.endsAt),
    });
    return { id: round.id };
  });
}
