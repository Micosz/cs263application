import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/db";
import { adminAuditLog, assets, notifications, reviewRounds, users, type User } from "@/db/schema";
import { POST as createRoundRoute } from "@/app/api/admin/rounds/route";
import { POST as updateRoundRoute } from "@/app/api/admin/rounds/[id]/route";
import { POST as deleteRoundRoute } from "@/app/api/admin/rounds/[id]/delete/route";
import { POST as notifyRoundRoute } from "@/app/api/admin/rounds/[id]/notify/route";
import { GET as cronRoute } from "@/app/api/cron/review-rounds/route";
import { requireAdmin } from "@/lib/auth";
import { fromBangkokInput, toBangkokInput } from "@/lib/bangkok-time";
import { AppError } from "@/lib/errors";
import { appLink } from "@/lib/line/config";
import { reviewRoundOpenedMessage, reviewRoundReminderMessage } from "@/lib/line/flex";
import { startSession } from "@/lib/session";
import { disposeAsset } from "@/services/admin-assets";
import { saveReview } from "@/services/commands";
import { getActiveRound } from "@/services/queries";
import {
  isReminderDue,
  notifyRoundByAdmin,
  roundRecipients,
  runReviewRoundJob,
  sendRoundNotifications,
  SKIP_REASONS,
} from "@/services/round-notify";
import {
  createRound,
  deleteRound,
  getRoundForAdmin,
  getRoundProgress,
  listRoundNotifications,
  listRoundsForAdmin,
  updateRound,
} from "@/services/rounds";
import { resetFixture, type Fixture } from "./fixtures";

/* Route Handler อ่าน cookie ผ่าน next/headers จึงแทนด้วยกล่องเก็บ cookie ในหน่วยความจำ (ดู tests/admin.test.ts) */
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    has: (name: string) => jar.has(name),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers({ "x-pathname": "/admin/rounds" }),
}));

const DAY = 86400_000;
let f: Fixture;
let K: User; // ผู้ดูแลระบบ
let round: typeof reviewRounds.$inferSelect; // รอบที่เปิดอยู่จาก fixture (เริ่มเมื่อวาน ปิดพรุ่งนี้)

beforeEach(async () => {
  f = await resetFixture();
  [K] = await getDb()
    .insert(users)
    .values({ username: "k", fullName: "คุณเค แอดมิน", departmentId: f.A.departmentId, role: "admin" })
    .returning();
  [round] = await getDb().select().from(reviewRounds);
  jar.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
afterAll(closeDb);

async function loginAs(u: User | null) {
  jar.clear();
  if (u) await startSession(u.id, "dev");
}
const post = (body?: unknown) =>
  new Request("http://localhost/api/admin/rounds", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
const ctx = (id: string | number) => ({ params: Promise.resolve({ id: String(id) }) });

async function expectAppError(p: Promise<unknown>, status: number, code?: string) {
  const err = await p.then(
    () => null,
    (e) => e,
  );
  expect(err).toBeInstanceOf(AppError);
  expect((err as AppError).status).toBe(status);
  if (code) expect((err as AppError).code).toBe(code);
  return err as AppError;
}

/** ค่าช่อง datetime-local (เวลาไทย) ห่างจากตอนนี้ n วัน */
const inDays = (n: number) => toBangkokInput(new Date(Date.now() + n * DAY));
const roundBody = (name: string, startDays: number, endDays: number) => ({
  name,
  startsAt: inDays(startDays),
  endsAt: inDays(endDays),
});
const auditRows = (action?: string) =>
  getDb()
    .select()
    .from(adminAuditLog)
    .where(action ? eq(adminAuditLog.action, action) : undefined);
const roundNotes = (roundId: number) => getDb().select().from(notifications).where(eq(notifications.roundId, roundId));

describe("สิทธิ์: เฉพาะผู้ดูแลระบบ", () => {
  it("ยังไม่ล็อกอิน: API รอบทบทวนตอบ 401", async () => {
    await loginAs(null);
    const responses = await Promise.all([
      createRoundRoute(post(roundBody("x", 30, 40))),
      updateRoundRoute(post(roundBody("x", 30, 40)), ctx(round.id)),
      deleteRoundRoute(post(), ctx(round.id)),
      notifyRoundRoute(post({ kind: "opened" }), ctx(round.id)),
    ]);
    for (const res of responses) expect(res.status).toBe(401);
  });

  it("บุคลากรเรียก API ทุกตัวได้ 403 และไม่มีอะไรเปลี่ยน ไม่มีการส่งแจ้งเตือน", async () => {
    await loginAs(f.A);
    const responses = await Promise.all([
      createRoundRoute(post(roundBody("x", 30, 40))),
      updateRoundRoute(post({ ...roundBody("x", 30, 40), name: "แก้ชื่อ" }), ctx(round.id)),
      deleteRoundRoute(post(), ctx(round.id)),
      notifyRoundRoute(post({ kind: "opened" }), ctx(round.id)),
      notifyRoundRoute(post({ kind: "reminder" }), ctx(round.id)),
    ]);
    for (const res of responses) {
      expect(res.status).toBe(403);
      expect((await res.json()).error).toBe("เฉพาะผู้ดูแลระบบเท่านั้น");
    }
    expect(await getDb().select().from(reviewRounds)).toHaveLength(1);
    expect((await getDb().select().from(reviewRounds))[0].name).toBe("รอบทดสอบ");
    expect(await roundNotes(round.id)).toHaveLength(0);
    expect(await auditRows()).toHaveLength(0);
  });

  it("service ตรวจสิทธิ์ซ้ำเอง: staff เรียกตรงก็ได้ 403", async () => {
    await expectAppError(listRoundsForAdmin(f.A), 403, "forbidden");
    await expectAppError(getRoundForAdmin(f.A, round.id), 403);
    await expectAppError(getRoundProgress(f.A, round.id), 403);
    await expectAppError(listRoundNotifications(f.A, round.id), 403);
    await expectAppError(createRound(f.A, roundBody("x", 30, 40)), 403);
    await expectAppError(updateRound(f.A, round.id, roundBody("x", 30, 40)), 403);
    await expectAppError(deleteRound(f.A, round.id), 403);
    await expectAppError(notifyRoundByAdmin(f.A, round.id, { kind: "opened" }), 403);
    expect(await roundNotes(round.id)).toHaveLength(0);
  });

  it("หน้า /admin/rounds/**: staff ได้ 404 แอดมินเข้าได้", async () => {
    await loginAs(f.A);
    const err = await requireAdmin().then(() => null, (e) => e);
    expect(String(err?.digest)).toContain("404");
    await loginAs(K);
    expect((await requireAdmin()).id).toBe(K.id);
  });
});

describe("เวลาไทยในฟอร์ม", () => {
  it("ค่าช่อง datetime-local ถือเป็นเวลา Asia/Bangkok และวันที่ที่ไม่มีจริงใช้ไม่ได้", () => {
    expect(fromBangkokInput("2027-03-01T08:00")?.toISOString()).toBe("2027-03-01T01:00:00.000Z");
    expect(fromBangkokInput("2027-03-01T00:30")?.toISOString()).toBe("2027-02-28T17:30:00.000Z");
    expect(toBangkokInput(new Date("2027-02-28T17:30:00Z"))).toBe("2027-03-01T00:30");
    expect(fromBangkokInput("2027-02-31T08:00")).toBeNull();
    expect(fromBangkokInput("2027-03-01 08:00")).toBeNull();
    expect(fromBangkokInput("")).toBeNull();
  });
});

describe("เพิ่ม/แก้ไขรอบทบทวน", () => {
  it("แอดมินเพิ่มรอบผ่าน API: เก็บเวลาตามเวลาไทย และบันทึกว่าใครเพิ่ม", async () => {
    await loginAs(K);
    const res = await createRoundRoute(post({ name: "  รอบ 1/2570 ", startsAt: "2027-03-01T08:00", endsAt: "2027-03-31T17:00" }));
    expect(res.status).toBe(200);
    const { id } = await res.json();
    const [r] = await getDb().select().from(reviewRounds).where(eq(reviewRounds.id, id));
    expect(r.name).toBe("รอบ 1/2570");
    expect(r.startsAt.toISOString()).toBe("2027-03-01T01:00:00.000Z");
    expect(r.endsAt.toISOString()).toBe("2027-03-31T10:00:00.000Z");
    const [log] = await auditRows("round.create");
    expect(log).toMatchObject({ actorId: K.id, targetType: "review_round", targetId: String(id), targetLabel: "รอบ 1/2570" });
  });

  it("ข้อมูลไม่ครบหรือปิดก่อนเริ่มได้ 400 ภาษาไทย", async () => {
    await loginAs(K);
    const bad = await createRoundRoute(post({ name: "x", startsAt: "2027-03-02T08:00", endsAt: "2027-03-02T08:00" }));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toBe("วันเวลาปิดรอบต้องอยู่หลังวันเวลาเริ่ม");
    const noName = await createRoundRoute(post({ name: " ", startsAt: "2027-03-01T08:00", endsAt: "2027-03-02T08:00" }));
    expect((await noName.json()).error).toBe("กรอกชื่อรอบ");
    const badDate = await createRoundRoute(post({ name: "x", startsAt: "2027-02-30T08:00", endsAt: "2027-03-02T08:00" }));
    expect((await badDate.json()).error).toBe("วันเวลาเริ่มไม่ถูกต้อง");
    expect(await getDb().select().from(reviewRounds)).toHaveLength(1);
  });

  it("ช่วงเวลาซ้อนกับรอบอื่นได้ 409 พร้อมชื่อรอบที่ชน แต่รอบที่ต่อกันพอดีเพิ่มได้", async () => {
    await loginAs(K);
    const res = await createRoundRoute(post(roundBody("ซ้อน", 0.5, 10)));
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("round_overlap");
    expect(body.error).toContain("“รอบทดสอบ”");

    // เริ่มเวลาเดียวกับที่รอบทดสอบปิด = ต่อกันพอดี ไม่ซ้อน (ตั้งเวลาปิดของ fixture ให้ตรงนาทีก่อน)
    const end = toBangkokInput(round.endsAt);
    await getDb().update(reviewRounds).set({ endsAt: fromBangkokInput(end)! }).where(eq(reviewRounds.id, round.id));
    const next = await createRound(K, {
      name: "รอบถัดไป",
      startsAt: end,
      endsAt: toBangkokInput(new Date(round.endsAt.getTime() + 10 * DAY)),
    });
    expect(next.id).toBeGreaterThan(round.id);
  });

  it("เพิ่มรอบที่ซ้อนกันพร้อมกัน: สำเร็จได้รอบเดียว อีกคำขอได้ 409", async () => {
    const results = await Promise.allSettled([
      createRound(K, roundBody("พร้อมกัน 1", 30, 40)),
      createRound(K, roundBody("พร้อมกัน 2", 35, 45)),
      createRound(K, roundBody("พร้อมกัน 3", 38, 50)),
    ]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(ok).toHaveLength(1);
    for (const r of failed) {
      expect(r.reason).toBeInstanceOf(AppError);
      expect((r.reason as AppError).code).toBe("round_overlap");
    }
    expect(await getDb().select().from(reviewRounds)).toHaveLength(2);
    expect(await auditRows("round.create")).toHaveLength(1);
  });

  it("ฐานข้อมูลกันรอบซ้อนเองแม้ไม่ผ่าน service (exclusion constraint)", async () => {
    const err = await getDb()
      .insert(reviewRounds)
      .values({ name: "ตรง", startsAt: new Date(Date.now()), endsAt: new Date(Date.now() + 5 * DAY) })
      .then(
        () => null,
        (e) => e,
      );
    expect(String(err?.cause?.code ?? err?.code)).toBe("23P01");
    const err2 = await getDb()
      .insert(reviewRounds)
      .values({ name: "กลับหัว", startsAt: new Date(Date.now() + 40 * DAY), endsAt: new Date(Date.now() + 39 * DAY) })
      .then(
        () => null,
        (e) => e,
      );
    expect(String(err2?.cause?.code ?? err2?.code)).toBe("23514");
  });

  it("รอบที่เริ่มแล้ว: แก้ชื่อ/เวลาปิดได้ แต่เปลี่ยนวันเริ่มไม่ได้ และปิดก่อนผลทบทวนล่าสุดไม่ได้", async () => {
    await saveReview(f.A, { assetId: f.laptop.id, result: "ok" });
    const start = toBangkokInput(round.startsAt);
    // fixture เก็บเวลาละเอียดถึงมิลลิวินาที ตั้งให้ตรงนาทีก่อน
    await getDb().update(reviewRounds).set({ startsAt: fromBangkokInput(start)! }).where(eq(reviewRounds.id, round.id));

    await loginAs(K);
    const moved = await updateRoundRoute(
      post({ name: "รอบทดสอบ", startsAt: toBangkokInput(new Date(round.startsAt.getTime() - 2 * DAY)), endsAt: inDays(1) }),
      ctx(round.id),
    );
    expect(moved.status).toBe(409);
    expect((await moved.json()).code).toBe("start_locked");

    const early = await updateRound(K, round.id, { name: "รอบทดสอบ", startsAt: start, endsAt: inDays(-0.5) }).then(
      () => null,
      (e) => e,
    );
    expect((early as AppError).code).toBe("end_before_reviews");

    const ok = await updateRound(K, round.id, { name: "รอบทดสอบ (ขยาย)", startsAt: start, endsAt: inDays(5) });
    expect(ok).toMatchObject({ changed: true });
    const [r] = await getDb().select().from(reviewRounds).where(eq(reviewRounds.id, round.id));
    expect(r.name).toBe("รอบทดสอบ (ขยาย)");
    const [log] = await auditRows("round.update");
    expect(Object.keys((log.details as { changes: object }).changes)).toEqual(["name", "endsAt"]);

    // บันทึกซ้ำค่าเดิม ไม่มีบันทึกเพิ่ม
    expect(await updateRound(K, round.id, { name: "รอบทดสอบ (ขยาย)", startsAt: start, endsAt: toBangkokInput(r.endsAt) })).toMatchObject({
      changed: false,
    });
    expect(await auditRows("round.update")).toHaveLength(1);
  });

  it("รอบที่ยังไม่เริ่ม: เลื่อนวันเริ่มได้ (ถ้าไม่ซ้อน) และลบได้ ส่วนรอบที่เริ่มแล้วลบไม่ได้", async () => {
    const { id } = await createRound(K, roundBody("ล่วงหน้า", 30, 40));
    await updateRound(K, id, roundBody("ล่วงหน้า", 20, 40));
    await expectAppError(updateRound(K, id, roundBody("ล่วงหน้า", 0.5, 40)), 409, "round_overlap");
    await expectAppError(deleteRound(K, round.id), 409, "round_started");

    await loginAs(K);
    const res = await deleteRoundRoute(post(), ctx(id));
    expect(res.status).toBe(200);
    expect(await getDb().select().from(reviewRounds)).toHaveLength(1);
    expect(await auditRows("round.delete")).toHaveLength(1);
    await expectAppError(getRoundForAdmin(K, id), 404);
    await expectAppError(getRoundForAdmin(K, "abc"), 404);
  });

  it("ช่วงเวลาแบบครึ่งเปิด: เปิดตั้งแต่เวลาเริ่ม และปิดเมื่อถึงเวลาปิดรอบ", async () => {
    expect((await getActiveRound(round.startsAt))?.id).toBe(round.id);
    expect(await getActiveRound(new Date(round.startsAt.getTime() - 1))).toBeNull();
    expect((await getActiveRound(new Date(round.endsAt.getTime() - 1)))?.id).toBe(round.id);
    expect(await getActiveRound(round.endsAt)).toBeNull();
  });
});

describe("ความคืบหน้าของรอบ", () => {
  it("นับทบทวนแล้ว/เหลือ ทั้งหมด ตามผู้รับผิดชอบ และตามห้อง", async () => {
    let p = await getRoundProgress(K, round.id);
    expect(p.overall).toMatchObject({ total: 3, reviewed: 0 });

    await saveReview(f.A, { assetId: f.laptop.id, result: "ok" });
    await saveReview(f.A, { assetId: f.laptop2.id, result: "broken", note: "จอแตก" });
    p = await getRoundProgress(K, round.id);
    expect(p.overall).toMatchObject({ total: 3, reviewed: 2, ok: 1, broken: 1, missing: 0 });
    expect(p.byCustodian.map((c) => [c.username, c.total, c.reviewed])).toEqual([
      ["m", 1, 0],
      ["a", 2, 2],
    ]);
    expect(p.byRoom.map((r) => [r.code, r.total, r.reviewed])).toEqual([
      ["M1", 1, 0],
      ["101", 2, 2],
    ]);

    const list = await listRoundsForAdmin(K);
    expect(list.total).toBe(3);
    expect(list.rounds[0]).toMatchObject({ id: round.id, reviewed: 2, status: "current" });
  });

  it("ครุภัณฑ์ที่จำหน่ายออกแล้วไม่นับในความคืบหน้าและไม่ทำให้ผู้รับผิดชอบเป็นผู้รับแจ้งเตือน", async () => {
    await saveReview(f.A, { assetId: f.laptop.id, result: "ok" });
    await disposeAsset(K, f.laptop.id, { reason: "ชำรุดเกินซ่อม" });
    await disposeAsset(K, f.mathAsset.id, { reason: "ชำรุดเกินซ่อม" });

    const p = await getRoundProgress(K, round.id);
    expect(p.overall).toMatchObject({ total: 1, reviewed: 0 });
    expect(p.byCustodian.map((c) => [c.username, c.total, c.reviewed])).toEqual([["a", 1, 0]]);
    expect(p.byRoom.map((r) => [r.code, r.total, r.reviewed])).toEqual([["101", 1, 0]]);

    const list = await listRoundsForAdmin(K);
    expect(list.total).toBe(1);
    expect(list.rounds[0]).toMatchObject({ id: round.id, reviewed: 0 });

    const opened = await roundRecipients(round.id, "review_round_opened");
    expect(opened.map((r) => [r.id, r.total, r.remaining])).toEqual([[f.A.id, 1, 1]]);
    const reminder = await roundRecipients(round.id, "review_round_reminder");
    expect(reminder.map((r) => r.id)).toEqual([f.A.id]);
  });
});

describe("ข้อความ LINE ของรอบทบทวน", () => {
  const reviewUrl = appLink("/review");
  const data = { roundName: "รอบ 1/2570", endsAt: new Date("2027-03-31T10:00:00Z"), total: 12, remaining: 5 };
  type Btn = { action: { type: string; label: string; uri: string } };
  const footer = (m: Record<string, unknown>) => (m.contents as { footer: { contents: Btn[] } }).footer.contents;

  it("ปุ่มเปิด /review ผ่าน LIFF ป้ายปุ่มไม่เกิน 20 ตัวอักษร และ altText ไม่เกิน 400", () => {
    expect(reviewUrl).toBe("https://liff.line.me/1234567890-AbCdEfGh/review");
    const opened = reviewRoundOpenedMessage(data, { reviewUrl });
    expect(opened.type).toBe("flex");
    expect(footer(opened)).toEqual([expect.objectContaining({ action: { type: "uri", label: "เริ่มทบทวน", uri: reviewUrl } })]);
    expect(String(opened.altText)).toContain("12 รายการ");
    expect(String(opened.altText)).toContain("31 มี.ค. 2570 เวลา 17:00 น.");

    const reminder = reviewRoundReminderMessage(data, { reviewUrl });
    expect(footer(reminder)[0].action).toEqual({ type: "uri", label: "ทบทวนต่อ", uri: reviewUrl });
    expect(String(reminder.altText)).toContain("เหลืออีก 5 รายการ");
    expect(JSON.stringify(reminder)).toContain("7 จาก 12 รายการ");

    for (const m of [opened, reminder]) {
      for (const b of footer(m)) expect(Array.from(b.action.label).length).toBeLessThanOrEqual(20);
    }
    const long = reviewRoundOpenedMessage({ ...data, roundName: "ก".repeat(1000) }, { reviewUrl });
    expect(String(long.altText).length).toBeLessThanOrEqual(400);
  });
});

describe("ส่งแจ้งเตือนรอบทบทวน", () => {
  /** C รับผิดชอบ 1 ชิ้นแต่ถูกปิดการใช้งาน → ไม่ใช่ผู้รับ, B/K ไม่มีครุภัณฑ์ → ไม่ใช่ผู้รับ */
  async function addInactiveCustodian() {
    await getDb()
      .insert(assets)
      .values({ code: "C-001", name: "เครื่องของซี", typeKey: "laptop", roomId: f.r102.id, custodianId: f.C.id });
    await getDb().update(users).set({ active: false }).where(eq(users.id, f.C.id));
  }

  it("ผู้รับ = ผู้ใช้ที่ใช้งานอยู่และรับผิดชอบครุภัณฑ์อย่างน้อย 1 ชิ้น (เตือนก่อนปิด: เฉพาะคนที่ยังไม่ครบ)", async () => {
    await addInactiveCustodian();
    const opened = await roundRecipients(round.id, "review_round_opened");
    expect(opened.map((r) => [r.id, r.total, r.remaining]).sort()).toEqual(
      [
        [f.A.id, 2, 2],
        [f.M.id, 1, 1],
      ].sort(),
    );
    await saveReview(f.A, { assetId: f.laptop.id, result: "ok" });
    await saveReview(f.A, { assetId: f.laptop2.id, result: "ok" });
    const reminder = await roundRecipients(round.id, "review_round_reminder");
    expect(reminder.map((r) => r.id)).toEqual([f.M.id]);
  });

  it("ยังไม่ตั้งค่า token / ยังไม่เชื่อม LINE / ปิดการแจ้งเตือน: ข้ามและบันทึกเหตุผล ไม่เรียก LINE", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const s = await sendRoundNotifications(round.id, "review_round_opened");
    expect(s).toMatchObject({ recipients: 2, created: 2, sent: 0, failed: 0, skipped: 2 });
    const rows = await roundNotes(round.id);
    const by = new Map(rows.map((r) => [r.recipientId, r]));
    expect(by.get(f.A.id)).toMatchObject({ status: "skipped", error: SKIP_REASONS.notConfigured, requestId: null, attempts: 0 });
    expect(by.get(f.M.id)).toMatchObject({ status: "skipped", error: SKIP_REASONS.noLine });

    vi.stubEnv("LINE_MESSAGING_CHANNEL_ACCESS_TOKEN", "token-123");
    await getDb().update(users).set({ notifyReview: false }).where(eq(users.id, f.A.id));
    const again = await sendRoundNotifications(round.id, "review_round_opened");
    expect(again).toMatchObject({ recipients: 2, created: 0, skipped: 2 });
    const [a] = (await roundNotes(round.id)).filter((r) => r.recipientId === f.A.id);
    expect(a).toMatchObject({ status: "skipped", error: SKIP_REASONS.notifyOff });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await roundNotes(round.id)).toHaveLength(2);
  });

  it("ส่งสำเร็จ: push ถึงคนที่เชื่อม LINE พร้อมปุ่มเริ่มทบทวน และเรียกซ้ำไม่ส่งซ้ำคนเดิม", async () => {
    vi.stubEnv("LINE_MESSAGING_CHANNEL_ACCESS_TOKEN", "token-123");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const s = await sendRoundNotifications(round.id, "review_round_opened");
    expect(s).toMatchObject({ recipients: 2, sent: 1, skipped: 1, failed: 0, alreadySent: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.line.me/v2/bot/message/push");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer token-123");
    const body = JSON.parse(String(init.body));
    expect(body.to).toBe("U-line-a");
    expect(body.messages[0].contents.footer.contents[0].action.uri).toBe("https://liff.line.me/1234567890-AbCdEfGh/review");
    expect(body.messages[0].altText).toContain("2 รายการ");
    const [row] = (await roundNotes(round.id)).filter((r) => r.recipientId === f.A.id);
    expect(row).toMatchObject({ status: "sent", httpStatus: 200, attempts: 1, kind: "review_round_opened" });
    expect(headers["X-Line-Retry-Key"]).toBe(row.retryKey);

    // M เพิ่งเชื่อม LINE: รันซ้ำส่งให้ M คนเดียว A ไม่ได้รับซ้ำ
    await getDb().update(users).set({ lineUserId: "U-line-m" }).where(eq(users.id, f.M.id));
    const again = await sendRoundNotifications(round.id, "review_round_opened");
    expect(again).toMatchObject({ recipients: 2, sent: 1, alreadySent: 1, created: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body)).to).toBe("U-line-m");

    const third = await sendRoundNotifications(round.id, "review_round_opened");
    expect(third).toMatchObject({ sent: 0, alreadySent: 2 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await roundNotes(round.id)).toHaveLength(2);
  });

  it("ส่งไม่สำเร็จ: บันทึก HTTP status และข้อความ แล้วส่งใหม่ด้วย retry key เดิม", async () => {
    vi.stubEnv("LINE_MESSAGING_CHANNEL_ACCESS_TOKEN", "token-123");
    const fail = vi.fn(async () => new Response('{"message":"Internal error"}', { status: 500 }));
    vi.stubGlobal("fetch", fail);
    const s = await sendRoundNotifications(round.id, "review_round_opened");
    expect(s).toMatchObject({ failed: 1, sent: 0 });
    const [row] = (await roundNotes(round.id)).filter((r) => r.recipientId === f.A.id);
    expect(row).toMatchObject({ status: "failed", httpStatus: 500, attempts: 1 });
    expect(row.error).toContain("Internal error");

    const ok = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", ok);
    const again = await sendRoundNotifications(round.id, "review_round_opened");
    expect(again).toMatchObject({ sent: 1 });
    expect((ok.mock.calls[0] as unknown as [string, RequestInit])[1].headers).toMatchObject({ "X-Line-Retry-Key": row.retryKey });
    const [after] = (await roundNotes(round.id)).filter((r) => r.recipientId === f.A.id);
    expect(after).toMatchObject({ status: "sent", attempts: 2, error: null });
  });

  it("เตือนก่อนปิด: ส่งเฉพาะคนที่ยังไม่ครบ พร้อมจำนวนที่เหลือ และแยกจากแจ้งเปิดรอบ", async () => {
    vi.stubEnv("LINE_MESSAGING_CHANNEL_ACCESS_TOKEN", "token-123");
    await getDb().update(users).set({ lineUserId: "U-line-m" }).where(eq(users.id, f.M.id));
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await sendRoundNotifications(round.id, "review_round_opened");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await saveReview(f.A, { assetId: f.laptop.id, result: "ok" });
    await saveReview(f.A, { assetId: f.laptop2.id, result: "ok" });
    const s = await sendRoundNotifications(round.id, "review_round_reminder");
    expect(s).toMatchObject({ recipients: 1, sent: 1 });
    const body = JSON.parse(String((fetchMock.mock.calls[2] as unknown as [string, RequestInit])[1].body));
    expect(body.to).toBe("U-line-m");
    expect(body.messages[0].altText).toContain("เหลืออีก 1 รายการ");
    expect(body.messages[0].contents.footer.contents[0].action.label).toBe("ทบทวนต่อ");
    const rows = await getDb()
      .select()
      .from(notifications)
      .where(and(eq(notifications.roundId, round.id), eq(notifications.kind, "review_round_reminder")));
    expect(rows.map((r) => r.recipientId)).toEqual([f.M.id]);
  });

  it("ส่งได้เฉพาะรอบที่เปิดอยู่", async () => {
    const { id } = await createRound(K, roundBody("ล่วงหน้า", 30, 40));
    await expectAppError(sendRoundNotifications(id, "review_round_opened"), 409, "round_not_open");
    await loginAs(K);
    const res = await notifyRoundRoute(post({ kind: "opened" }), ctx(id));
    expect(res.status).toBe(409);
    expect(await roundNotes(id)).toHaveLength(0);
  });

  it("แอดมินกดส่งผ่าน API: ได้สรุปผล และบันทึกการกระทำพร้อมจำนวน", async () => {
    await loginAs(K);
    const res = await notifyRoundRoute(post({ kind: "opened" }), ctx(round.id));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ recipients: 2, skipped: 2, sent: 0 });
    const [log] = await auditRows("round.notify_open");
    expect(log).toMatchObject({ actorId: K.id, targetType: "review_round", targetId: String(round.id) });
    expect(log.details).toMatchObject({ recipients: 2, skipped: 2 });

    const bad = await notifyRoundRoute(post({ kind: "x" }), ctx(round.id));
    expect(bad.status).toBe(400);
  });

  it("แจ้งเตือนคำขอส่งต่อยังทำงานเหมือนเดิมเมื่อมีแจ้งเตือนรอบในตารางเดียวกัน", async () => {
    await sendRoundNotifications(round.id, "review_round_opened");
    const summary = await listRoundNotifications(K, round.id);
    expect(summary.summary.review_round_opened).toMatchObject({ skipped: 2, sent: 0 });
    // แถวรอบทบทวนต้องผูกกับรอบอย่างเดียว (ไม่ผูกคำขอ)
    const err = await getDb()
      .insert(notifications)
      .values({ recipientId: f.A.id, kind: "review_round_opened" })
      .then(
        () => null,
        (e) => e,
      );
    expect(String(err?.cause?.code ?? err?.code)).toBe("23514");
  });
});

describe("งานอัตโนมัติรายวัน /api/cron/review-rounds", () => {
  const cronReq = (auth?: string) =>
    new Request("http://localhost/api/cron/review-rounds", { headers: auth ? { Authorization: auth } : {} });

  it("ไม่ได้ตั้ง CRON_SECRET: ปิดอยู่ (503)", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const res = await cronRoute(cronReq("Bearer anything"));
    expect(res.status).toBe(503);
    expect(await roundNotes(round.id)).toHaveLength(0);
  });

  it("ไม่มีหรือ secret ไม่ตรง: 401 และไม่ส่งอะไร", async () => {
    vi.stubEnv("CRON_SECRET", "cron-secret-0123456789abcdef0123456789");
    for (const auth of [undefined, "Bearer wrong", "cron-secret-0123456789abcdef0123456789", "Bearer cron-secret-0123456789abcdef012345678"]) {
      const res = await cronRoute(cronReq(auth));
      expect(res.status).toBe(401);
    }
    expect(await roundNotes(round.id)).toHaveLength(0);
  });

  it("secret ถูก: แจ้งเปิดรอบ + เตือนก่อนปิดเมื่อถึงช่วง บันทึกครั้งแรก และรันซ้ำไม่ส่งซ้ำ/ไม่บันทึกซ้ำ", async () => {
    vi.stubEnv("CRON_SECRET", "cron-secret-0123456789abcdef0123456789");
    vi.stubEnv("LINE_MESSAGING_CHANNEL_ACCESS_TOKEN", "token-123");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await cronRoute(cronReq("Bearer cron-secret-0123456789abcdef0123456789"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.round).toMatchObject({ id: round.id });
    expect(body.opened).toMatchObject({ recipients: 2, sent: 1, skipped: 1 });
    // รอบทดสอบเปิดมาแล้ว 1 วันและเหลือไม่ถึง 7 วัน จึงถึงช่วงเตือนก่อนปิด
    expect(body.reminder).toMatchObject({ recipients: 2, sent: 1, skipped: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const logs = await auditRows();
    expect(logs.map((l) => [l.action, l.actorId, (l.details as { via?: string }).via]).sort()).toEqual([
      ["round.notify_open", null, "cron"],
      ["round.notify_reminder", null, "cron"],
    ]);

    const again = await cronRoute(cronReq("Bearer cron-secret-0123456789abcdef0123456789"));
    expect((await again.json()).opened).toMatchObject({ sent: 0, alreadySent: 1, skipped: 1, created: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await auditRows()).toHaveLength(2);
  });

  it("ไม่มีรอบที่เปิดอยู่: ไม่ทำอะไร", async () => {
    await getDb().delete(reviewRounds);
    expect(await runReviewRoundJob()).toEqual({ round: null, opened: null, reminder: null });
  });

  it("ช่วงเตือนก่อนปิด: ภายใน 7 วันก่อนปิด และรอบเปิดมาแล้วอย่างน้อย 1 วัน", () => {
    const now = new Date("2027-03-25T01:00:00Z");
    const r = (startDaysAgo: number, endInDays: number) => ({
      startsAt: new Date(now.getTime() - startDaysAgo * DAY),
      endsAt: new Date(now.getTime() + endInDays * DAY),
    });
    expect(isReminderDue(r(20, 10), now)).toBe(false);
    expect(isReminderDue(r(20, 7), now)).toBe(true);
    expect(isReminderDue(r(20, 1), now)).toBe(true);
    expect(isReminderDue(r(0.5, 3), now)).toBe(false);
    expect(isReminderDue(r(20, 0), now)).toBe(false);
  });
});
