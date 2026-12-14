import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  assets,
  notifications,
  reviewRounds,
  reviews,
  users,
  type NotificationStatus,
  type ReviewRound,
  type RoundNotificationKind,
  type User,
} from "@/db/schema";
import { Errors } from "@/lib/errors";
import { appLink, isMessagingConfigured } from "@/lib/line/config";
import { reviewRoundOpenedMessage, reviewRoundReminderMessage } from "@/lib/line/flex";
import { pushMessage, type LineMessage } from "@/lib/line/messaging";
import { logAdminAction } from "./audit";
import { assertAdmin } from "./permissions";
import { getActiveRound } from "./queries";
import { parseRoundId, reviewableAssets, roundLabel } from "./rounds";

/*
 * แจ้งเตือนรอบทบทวนทาง LINE
 * - review_round_opened: เปิดรอบแล้ว ถึงผู้ใช้ที่ใช้งานอยู่ซึ่งรับผิดชอบครุภัณฑ์ที่ต้องทบทวนอย่างน้อย 1 ชิ้น
 * - review_round_reminder: เตือนก่อนปิดรอบ เฉพาะคนที่ยังทบทวนไม่ครบในรอบนั้น
 * หนึ่งแถวใน notifications ต่อ (รอบ, ประเภท, ผู้รับ) (unique index) — เรียกซ้ำกี่ครั้งก็ไม่ส่งซ้ำให้คนที่ส่งสำเร็จแล้ว
 * แถวที่ failed/pending/skipped จะถูกลองใหม่ (ใช้ X-Line-Retry-Key เดิมของแถว LINE จึงไม่ส่งซ้ำแม้สองงานรันพร้อมกัน)
 */

/** เตือนก่อนปิดรอบกี่วัน (ตรงกับข้อความในหน้าบัญชี “เปิดรอบทบทวน และเตือนก่อนปิด 7 วัน”) */
export const ROUND_REMINDER_DAYS = 7;
/** ไม่เตือนก่อนปิดในวันแรกของรอบ (รอบสั้นกว่า 7 วันจะไม่ได้ทั้งแจ้งเปิดและเตือนในวันเดียวกัน) */
const REMINDER_MIN_AGE_MS = 24 * 60 * 60 * 1000;
/** ส่งพร้อมกันได้ครั้งละกี่คน (ให้จบในเวลาจำกัดของ serverless และไม่ยิง LINE ถี่เกินไป) */
const PUSH_CONCURRENCY = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

export const ROUND_KIND_LABELS: Record<RoundNotificationKind, string> = {
  review_round_opened: "แจ้งเปิดรอบ",
  review_round_reminder: "เตือนก่อนปิดรอบ",
};

export const SKIP_REASONS = {
  notifyOff: "ผู้รับปิดการแจ้งเตือนรอบทบทวนในหน้าบัญชี",
  noLine: "ผู้รับยังไม่เชื่อม LINE",
  notConfigured: "ยังไม่ได้ตั้งค่า LINE_MESSAGING_CHANNEL_ACCESS_TOKEN",
} as const;

type Recipient = Pick<User, "id" | "lineUserId" | "notifyReview"> & { total: number; remaining: number };

/** ผู้รับของรอบ: ผู้ใช้ที่ใช้งานอยู่และรับผิดชอบครุภัณฑ์ที่ต้องทบทวน พร้อมจำนวนทั้งหมด/ที่ยังเหลือในรอบนี้ */
export async function roundRecipients(roundId: number, kind: RoundNotificationKind): Promise<Recipient[]> {
  const rows = await getDb()
    .select({
      id: users.id,
      lineUserId: users.lineUserId,
      notifyReview: users.notifyReview,
      total: sql<number>`count(*)::int`,
      remaining: sql<number>`(count(*) - count(${reviews.id}))::int`,
    })
    .from(assets)
    .innerJoin(users, eq(users.id, assets.custodianId))
    .leftJoin(reviews, and(eq(reviews.assetId, assets.id), eq(reviews.roundId, roundId)))
    .where(and(reviewableAssets(), eq(users.active, true)))
    .groupBy(users.id)
    .orderBy(users.id);
  return kind === "review_round_reminder" ? rows.filter((r) => r.remaining > 0) : rows;
}

export type RoundNotifySummary = {
  roundId: number;
  kind: RoundNotificationKind;
  /** จำนวนผู้รับทั้งหมดของรอบนี้ (รวมคนที่ส่งสำเร็จไปแล้วก่อนหน้า) */
  recipients: number;
  /** ผู้รับใหม่ที่เพิ่งมีแถวในครั้งนี้ */
  created: number;
  /** ส่งสำเร็จในครั้งนี้ */
  sent: number;
  failed: number;
  skipped: number;
  /** ส่งสำเร็จไปแล้วก่อนหน้า ครั้งนี้จึงไม่ส่งซ้ำ */
  alreadySent: number;
};

/** รันงานแบบจำกัดจำนวนที่ทำพร้อมกัน */
async function runPool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let next = 0;
  const worker = async () => {
    while (next < items.length) await fn(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

/**
 * ส่งแจ้งเตือนของรอบให้ผู้รับทุกคนที่ยังไม่ได้รับ แล้วบันทึกผลตามจริงใน notifications
 * (sent / failed + HTTP status + ข้อความ error / skipped + เหตุผล) ส่งได้เฉพาะรอบที่เปิดอยู่
 */
export async function sendRoundNotifications(
  roundId: number,
  kind: RoundNotificationKind,
  opts: { now?: Date; fallbackOrigin?: string } = {},
): Promise<RoundNotifySummary> {
  const now = opts.now ?? new Date();
  const db = getDb();
  const [round] = await db.select().from(reviewRounds).where(eq(reviewRounds.id, roundId));
  if (!round) throw Errors.notFound("ไม่พบรอบทบทวนนี้");
  if (!(round.startsAt <= now && now < round.endsAt)) {
    throw Errors.conflict("round_not_open", "ส่งแจ้งเตือนได้เฉพาะรอบที่เปิดอยู่ (เริ่มแล้วและยังไม่ปิด)");
  }

  const summary: RoundNotifySummary = { roundId, kind, recipients: 0, created: 0, sent: 0, failed: 0, skipped: 0, alreadySent: 0 };
  const recipients = await roundRecipients(roundId, kind);
  summary.recipients = recipients.length;
  if (!recipients.length) return summary;

  // สร้างแถวไว้ก่อน (commit แล้ว) เพื่อให้ retry key ของแต่ละคนคงที่ก่อนเรียก LINE
  const created = await db
    .insert(notifications)
    .values(recipients.map((r) => ({ roundId, kind, recipientId: r.id })))
    .onConflictDoNothing()
    .returning({ id: notifications.id });
  summary.created = created.length;
  const rows = await db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.roundId, roundId),
        eq(notifications.kind, kind),
        inArray(
          notifications.recipientId,
          recipients.map((r) => r.id),
        ),
      ),
    );
  const byUser = new Map(recipients.map((r) => [r.id, r]));
  const reviewUrl = appLink("/review", opts.fallbackOrigin);
  const configured = isMessagingConfigured();

  const todo = rows.filter((row) => {
    if (row.status !== "sent") return true;
    summary.alreadySent++;
    return false;
  });

  await runPool(todo, PUSH_CONCURRENCY, async (row) => {
    const r = byUser.get(row.recipientId)!;
    const message = buildMessage(round, kind, r, reviewUrl);
    let status: NotificationStatus;
    let error: string | null = null;
    let httpStatus: number | null = null;
    let pushed = false;
    if (!r.notifyReview) {
      status = "skipped";
      error = SKIP_REASONS.notifyOff;
    } else if (!r.lineUserId) {
      status = "skipped";
      error = SKIP_REASONS.noLine;
    } else if (!configured) {
      status = "skipped";
      error = SKIP_REASONS.notConfigured;
    } else {
      const res = await pushMessage(r.lineUserId, [message], row.retryKey);
      pushed = true;
      status = res.ok ? "sent" : "failed";
      error = res.ok ? null : (res.error ?? "ส่งไม่สำเร็จ");
      httpStatus = res.status;
    }
    summary[status === "sent" ? "sent" : status === "failed" ? "failed" : "skipped"]++;
    await db
      .update(notifications)
      .set({
        status,
        error,
        httpStatus,
        payload: message,
        // นับเฉพาะครั้งที่ส่งถึง LINE จริง (แถวที่ข้ามถูกตรวจใหม่ทุกครั้งที่รันโดยไม่นับเพิ่ม)
        ...(pushed ? { attempts: sql`${notifications.attempts} + 1` } : {}),
        sentAt: status === "sent" ? new Date() : null,
      })
      // กันเขียนทับแถวที่งานอื่นส่งสำเร็จไปแล้วระหว่างนี้
      .where(and(eq(notifications.id, row.id), sql`${notifications.status} <> 'sent'`));
  });
  return summary;
}

function buildMessage(round: ReviewRound, kind: RoundNotificationKind, r: Recipient, reviewUrl: string): LineMessage {
  const data = { roundName: round.name, endsAt: round.endsAt, total: r.total, remaining: r.remaining };
  return kind === "review_round_opened"
    ? reviewRoundOpenedMessage(data, { reviewUrl })
    : reviewRoundReminderMessage(data, { reviewUrl });
}

/* ---------------------------- ปุ่มในหน้าแอดมิน ---------------------------- */

export const notifyInput = z.object({
  kind: z.enum(["opened", "reminder"], { error: "ไม่ระบุประเภทแจ้งเตือน" }),
});

const KIND_OF = { opened: "review_round_opened", reminder: "review_round_reminder" } as const;
const ACTION_OF = { review_round_opened: "round.notify_open", review_round_reminder: "round.notify_reminder" } as const;

/** ผู้ดูแลระบบกด "ส่งแจ้งเตือนเปิดรอบ" หรือ "เตือนคนที่ยังไม่ครบ" (กดซ้ำได้ ไม่ส่งซ้ำคนที่ได้รับแล้ว) */
export async function notifyRoundByAdmin(admin: User, id: unknown, raw: unknown, fallbackOrigin?: string) {
  assertAdmin(admin);
  const roundId = parseRoundId(id);
  const kind = KIND_OF[notifyInput.parse(raw).kind];
  const summary = await sendRoundNotifications(roundId, kind, { fallbackOrigin });
  const [round] = await getDb().select().from(reviewRounds).where(eq(reviewRounds.id, roundId));
  await logAdminAction(getDb(), admin, ACTION_OF[kind], { type: "review_round", id: roundId, label: roundLabel(round) }, summaryDetails(summary));
  return summary;
}

const summaryDetails = (s: RoundNotifySummary) => ({
  recipients: s.recipients,
  created: s.created,
  sent: s.sent,
  failed: s.failed,
  skipped: s.skipped,
  alreadySent: s.alreadySent,
});

/* ---------------------------- งานอัตโนมัติรายวัน ---------------------------- */

/** ถึงช่วงเตือนก่อนปิดรอบหรือยัง (ภายใน ROUND_REMINDER_DAYS วันก่อนปิด และรอบเปิดมาแล้วอย่างน้อย 1 วัน) */
export function isReminderDue(round: Pick<ReviewRound, "startsAt" | "endsAt">, now = new Date()) {
  return (
    now.getTime() >= round.endsAt.getTime() - ROUND_REMINDER_DAYS * DAY_MS &&
    now.getTime() - round.startsAt.getTime() >= REMINDER_MIN_AGE_MS &&
    now < round.endsAt
  );
}

/**
 * งานรายวัน (Vercel Cron → GET /api/cron/review-rounds):
 * 1) ส่งแจ้งเตือนเปิดรอบของรอบที่เปิดอยู่ให้คนที่ยังไม่ได้รับ (รอบที่ตั้งเริ่มไว้ล่วงหน้าจะถูกแจ้งในการรันครั้งแรกหลังเริ่ม)
 * 2) ถ้าเหลือไม่เกิน ROUND_REMINDER_DAYS วันก่อนปิด ส่งเตือนคนที่ยังทบทวนไม่ครบ (คนละครั้งต่อรอบ)
 * บันทึกลง admin_audit_log (ผู้ทำ = ระบบ) เฉพาะครั้งที่มีการส่งหรือข้ามรายการใหม่
 */
export async function runReviewRoundJob(now = new Date(), fallbackOrigin?: string) {
  const round = await getActiveRound(now);
  if (!round) return { round: null, opened: null, reminder: null };
  const opened = await sendRoundNotifications(round.id, "review_round_opened", { now, fallbackOrigin });
  const reminder = isReminderDue(round, now)
    ? await sendRoundNotifications(round.id, "review_round_reminder", { now, fallbackOrigin })
    : null;
  const target = { type: "review_round", id: round.id, label: roundLabel(round) };
  for (const s of [opened, reminder]) {
    if (!s) continue;
    // แถวที่ข้ามซ้ำทุกวัน (เช่น ยังไม่เชื่อม LINE) ไม่ต้องบันทึกทุกวัน บันทึกเมื่อมีการส่งหรือมีผู้รับใหม่
    if (s.sent + s.failed + s.created > 0) {
      await logAdminAction(getDb(), null, ACTION_OF[s.kind], target, { ...summaryDetails(s), via: "cron" });
    }
  }
  return { round: { id: round.id, name: round.name }, opened, reminder };
}
