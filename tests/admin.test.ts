import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/db";
import { adminAuditLog, sessions, users, type User } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { sha256 } from "@/lib/crypto";
import { requireAdmin } from "@/lib/auth";
import { startSession, readSessionUser } from "@/lib/session";
import { POST as createUserRoute } from "@/app/api/admin/users/route";
import { POST as updateUserRoute } from "@/app/api/admin/users/[id]/route";
import { POST as activeRoute } from "@/app/api/admin/users/[id]/active/route";
import { POST as linkCodeRoute } from "@/app/api/admin/users/[id]/link-code/route";
import { POST as unlinkRoute } from "@/app/api/admin/users/[id]/unlink-line/route";
import { linkWithCode, normalizeLinkCode } from "@/services/account";
import {
  createUser,
  issueLinkCode,
  listUsersForAdmin,
  setUserActive,
  unlinkUserLine,
  updateUser,
} from "@/services/admin";
import { listAdminLog } from "@/services/audit";
import { reloadUser, resetFixture, type Fixture } from "./fixtures";

/*
 * Route Handler อ่าน cookie ผ่าน next/headers ซึ่งใช้ได้เฉพาะตอนมี request จริง
 * จึงแทน cookies() ด้วยกล่องเก็บ cookie ในหน่วยความจำ แล้วสร้าง session จริงในฐานข้อมูลด้วย startSession
 * (การตรวจ session → ผู้ใช้ → สิทธิ์ ยังเป็นโค้ดจริงทั้งหมด)
 */
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    has: (name: string) => jar.has(name),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers({ "x-pathname": "/admin" }),
}));

let f: Fixture;
let K: User; // ผู้ดูแลระบบ
beforeEach(async () => {
  f = await resetFixture();
  [K] = await getDb()
    .insert(users)
    .values({ username: "k", fullName: "คุณเค แอดมิน", departmentId: f.A.departmentId, role: "admin" })
    .returning();
  jar.clear();
});
afterAll(closeDb);

async function loginAs(u: User | null) {
  jar.clear();
  if (u) await startSession(u.id, "dev");
}

const post = (body?: unknown) =>
  new Request("http://localhost/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

async function expectAppError(p: Promise<unknown>, status: number, code?: string) {
  const err = await p.then(
    () => null,
    (e) => e,
  );
  expect(err).toBeInstanceOf(AppError);
  expect((err as AppError).status).toBe(status);
  if (code) expect((err as AppError).code).toBe(code);
}

const auditRows = (action?: string) =>
  getDb()
    .select()
    .from(adminAuditLog)
    .where(action ? eq(adminAuditLog.action, action) : undefined);

const newUser = { username: "New.User", fullName: "คุณใหม่ ทดสอบ", position: "นักวิชาการ", departmentId: 0, role: "staff" };

describe("สิทธิ์: เฉพาะผู้ดูแลระบบ", () => {
  it("ยังไม่ล็อกอิน: API แอดมินตอบ 401", async () => {
    await loginAs(null);
    const res = await createUserRoute(post({ ...newUser, departmentId: f.A.departmentId }));
    expect(res.status).toBe(401);
  });

  it("บุคลากร (staff) เรียก API แอดมินทุกตัวได้ 403 และไม่มีอะไรเปลี่ยน", async () => {
    await loginAs(f.A);
    const responses = await Promise.all([
      createUserRoute(post({ ...newUser, departmentId: f.A.departmentId })),
      updateUserRoute(post({ username: "b", fullName: "x", departmentId: f.B.departmentId, role: "admin" }), ctx(f.B.id)),
      activeRoute(post({ active: false }), ctx(f.B.id)),
      linkCodeRoute(post(), ctx(f.C.id)),
      unlinkRoute(post(), ctx(f.B.id)),
    ]);
    for (const res of responses) {
      expect(res.status).toBe(403);
      expect((await res.json()).error).toBe("เฉพาะผู้ดูแลระบบเท่านั้น");
    }
    expect(await reloadUser(f.B)).toMatchObject({ role: "staff", active: true, lineUserId: "U-line-b" });
    expect((await reloadUser(f.C)).linkCodeHash).toBeNull();
    expect(await auditRows()).toHaveLength(0);
  });

  it("service ตรวจสิทธิ์ซ้ำเอง: staff เรียกตรงก็ได้ 403", async () => {
    await expectAppError(listUsersForAdmin(f.A), 403, "forbidden");
    await expectAppError(listAdminLog(f.A), 403, "forbidden");
    await expectAppError(createUser(f.A, { ...newUser, departmentId: f.A.departmentId }), 403, "forbidden");
    await expectAppError(updateUser(f.A, f.A.id, { username: "a", fullName: "x", departmentId: f.A.departmentId, role: "admin" }), 403);
    await expectAppError(setUserActive(f.A, f.B.id, { active: false }), 403);
    await expectAppError(issueLinkCode(f.A, f.A.id), 403);
    await expectAppError(unlinkUserLine(f.A, f.B.id), 403);
    expect((await reloadUser(f.A)).role).toBe("staff");
  });

  it("หน้า /admin: staff ได้ 404 (ไม่ render ข้อมูลแอดมิน), ยังไม่ล็อกอินไปหน้าเข้าสู่ระบบ, แอดมินเข้าได้", async () => {
    await loginAs(f.A);
    const staffErr = await requireAdmin().then(() => null, (e) => e);
    expect(String(staffErr?.digest)).toContain("404");

    await loginAs(null);
    const anonErr = await requireAdmin().then(() => null, (e) => e);
    expect(String(anonErr?.digest)).toContain("NEXT_REDIRECT");
    expect(String(anonErr?.digest)).toContain("/login?next=%2Fadmin");

    await loginAs(K);
    expect((await requireAdmin()).id).toBe(K.id);
  });

  it("แอดมินที่ถูกปิดการใช้งาน session เดิมใช้ไม่ได้ทันที", async () => {
    const [L] = await getDb()
      .insert(users)
      .values({ username: "l", fullName: "คุณแอล แอดมิน", departmentId: f.A.departmentId, role: "admin" })
      .returning();
    await loginAs(L);
    await setUserActive(K, L.id, { active: false });
    const res = await createUserRoute(post({ ...newUser, departmentId: f.A.departmentId }));
    expect(res.status).toBe(401);
  });
});

describe("เพิ่ม/แก้ไขผู้ใช้", () => {
  it("แอดมินเพิ่มผู้ใช้ผ่าน API: ชื่อผู้ใช้เป็นตัวพิมพ์เล็ก และบันทึกว่าใครเพิ่ม", async () => {
    await loginAs(K);
    const res = await createUserRoute(post({ ...newUser, departmentId: f.A.departmentId }));
    expect(res.status).toBe(200);
    const { id } = await res.json();
    const [u] = await getDb().select().from(users).where(eq(users.id, id));
    expect(u).toMatchObject({ username: "new.user", fullName: "คุณใหม่ ทดสอบ", role: "staff", active: true, lineUserId: null });
    const [log] = await auditRows("user.create");
    expect(log).toMatchObject({ actorId: K.id, targetType: "user", targetId: id, targetLabel: "คุณใหม่ ทดสอบ (new.user)" });
  });

  it("ชื่อผู้ใช้ซ้ำได้ 409 ภาษาไทย, ชื่อผู้ใช้ผิดรูปแบบได้ 400", async () => {
    await loginAs(K);
    const dup = await createUserRoute(post({ ...newUser, username: "A", departmentId: f.A.departmentId }));
    expect(dup.status).toBe(409);
    expect((await dup.json()).error).toContain("มีชื่อผู้ใช้ TU นี้ในระบบแล้ว");
    const bad = await createUserRoute(post({ ...newUser, username: "ชื่อไทย", departmentId: f.A.departmentId }));
    expect(bad.status).toBe(400);
    const noDept = await createUserRoute(post({ ...newUser, departmentId: 9999 }));
    expect(noDept.status).toBe(400);
    await expectAppError(updateUser(K, f.C.id, { username: "b", fullName: "คุณซี", departmentId: f.C.departmentId, role: "staff" }), 409, "username_taken");
  });

  it("แก้ไขข้อมูลและเปลี่ยนบทบาท: บันทึกค่าก่อน/หลัง", async () => {
    await loginAs(K);
    const res = await updateUserRoute(
      post({ username: "c", fullName: "คุณซี แก้ชื่อ", position: "หัวหน้างาน", departmentId: f.C.departmentId, role: "admin" }),
      ctx(f.C.id),
    );
    expect(res.status).toBe(200);
    expect(await reloadUser(f.C)).toMatchObject({ fullName: "คุณซี แก้ชื่อ", position: "หัวหน้างาน", role: "admin" });
    const [upd] = await auditRows("user.update");
    expect(upd.details).toEqual({
      changes: {
        fullName: { from: "คุณซี ทดสอบ", to: "คุณซี แก้ชื่อ" },
        position: { from: "", to: "หัวหน้างาน" },
      },
    });
    const [role] = await auditRows("user.role");
    expect(role).toMatchObject({ actorId: K.id, targetId: f.C.id, details: { from: "staff", to: "admin" } });

    // บันทึกซ้ำโดยไม่เปลี่ยนอะไร ไม่สร้างบันทึกใหม่
    await updateUser(K, f.C.id, { username: "c", fullName: "คุณซี แก้ชื่อ", position: "หัวหน้างาน", departmentId: f.C.departmentId, role: "admin" });
    expect(await auditRows()).toHaveLength(2);
  });
});

describe("กันลดสิทธิ์/ปิดผู้ดูแลระบบคนสุดท้าย", () => {
  it("แอดมินคนเดียวลดสิทธิ์หรือปิดการใช้งานตัวเองไม่ได้", async () => {
    await expectAppError(updateUser(K, K.id, { username: "k", fullName: K.fullName, departmentId: K.departmentId, role: "staff" }), 409, "last_admin");
    await expectAppError(setUserActive(K, K.id, { active: false }), 409, "last_admin");
    expect(await reloadUser(K)).toMatchObject({ role: "admin", active: true });
  });

  it("มีแอดมินหลายคน: ยังเปลี่ยนบทบาท/ปิดตัวเองไม่ได้ แต่ลดสิทธิ์คนอื่นได้", async () => {
    await updateUser(K, f.B.id, { username: "b", fullName: f.B.fullName, departmentId: f.B.departmentId, role: "admin" });
    await expectAppError(updateUser(K, K.id, { username: "k", fullName: K.fullName, departmentId: K.departmentId, role: "staff" }), 403);
    await expectAppError(setUserActive(K, K.id, { active: false }), 403);
    const B = await reloadUser(f.B);
    await updateUser(B, K.id, { username: "k", fullName: K.fullName, departmentId: K.departmentId, role: "staff" });
    expect((await reloadUser(K)).role).toBe("staff");
  });

  it("แอดมินสองคนลดสิทธิ์กันพร้อมกัน: สำเร็จได้แค่คนเดียว เหลือแอดมินอย่างน้อย 1 คน", async () => {
    await updateUser(K, f.B.id, { username: "b", fullName: f.B.fullName, departmentId: f.B.departmentId, role: "admin" });
    const B = await reloadUser(f.B);
    const results = await Promise.allSettled([
      updateUser(K, B.id, { username: "b", fullName: B.fullName, departmentId: B.departmentId, role: "staff" }),
      setUserActive(B, K.id, { active: false }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const admins = await getDb()
      .select()
      .from(users)
      .where(and(eq(users.role, "admin"), eq(users.active, true)));
    expect(admins).toHaveLength(1);
  });
});

describe("ออกรหัสเชื่อมบัญชี", () => {
  it("แสดงรหัสครั้งเดียว เก็บเฉพาะ hash อายุ 7 วัน ล้างจำนวนครั้งที่ผิด และใช้ผูก LINE ได้", async () => {
    await getDb().update(users).set({ linkFailedAttempts: 4 }).where(eq(users.id, f.C.id));
    await loginAs(K);
    const res = await linkCodeRoute(post(), ctx(f.C.id));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(body.code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);

    const c = await reloadUser(f.C);
    expect(c.linkCodeHash).toBe(sha256(normalizeLinkCode(body.code)));
    expect(c.linkFailedAttempts).toBe(0);
    const days = (c.linkCodeExpiresAt!.getTime() - Date.now()) / 86400_000;
    expect(days).toBeGreaterThan(6.99);
    expect(days).toBeLessThanOrEqual(7);

    // บันทึกว่าใครออกรหัส แต่ไม่มีตัวรหัสในบันทึก
    const [log] = await auditRows("user.link_code");
    expect(log).toMatchObject({ actorId: K.id, targetId: f.C.id });
    const logText = JSON.stringify(log);
    expect(logText).not.toContain(body.code);
    expect(logText).not.toContain(normalizeLinkCode(body.code));
    expect(logText).not.toContain(c.linkCodeHash!);

    // รายชื่อผู้ใช้ในหน้าแอดมินไม่ส่ง hash ออกไป
    const row = (await listUsersForAdmin(K)).find((u) => u.id === f.C.id)!;
    expect(row).not.toHaveProperty("linkCodeHash");
    expect(row.codePending).toBe(true);

    const linked = await linkWithCode({ sub: "U-c-real", name: "C on LINE" }, { username: "c", code: body.code });
    expect(linked.ok).toBe(true);
    expect(await reloadUser(f.C)).toMatchObject({ lineUserId: "U-c-real", linkCodeHash: null });
  });

  it("ออกใหม่แล้วรหัสเดิมใช้ไม่ได้ และผู้ใช้ที่ปิดการใช้งานออกรหัสไม่ได้", async () => {
    const first = await issueLinkCode(K, f.C.id);
    await issueLinkCode(K, f.C.id);
    const r = await linkWithCode({ sub: "U-c", name: "C" }, { username: "c", code: first.code });
    expect(r.ok).toBe(false);

    await setUserActive(K, f.C.id, { active: false });
    await expectAppError(issueLinkCode(K, f.C.id), 409, "inactive");
  });
});

describe("ยกเลิกการเชื่อม LINE ของผู้ใช้คนอื่น", () => {
  it("ล้าง LINE และออกจากระบบทุกอุปกรณ์ของผู้ใช้นั้น", async () => {
    // คนที่ผูกผิดกำลังล็อกอินเป็น B อยู่
    await getDb()
      .insert(sessions)
      .values({ id: "wrong-person-session", userId: f.B.id, via: "line", expiresAt: new Date(Date.now() + 86400_000) });
    await loginAs(K);
    const res = await unlinkRoute(post(), ctx(f.B.id));
    expect(res.status).toBe(200);
    expect(await reloadUser(f.B)).toMatchObject({ lineUserId: null, lineDisplayName: null, lineLinkedAt: null });
    expect(await getDb().select().from(sessions).where(eq(sessions.userId, f.B.id))).toHaveLength(0);
    // session ของแอดมินเองยังอยู่
    expect((await readSessionUser())?.id).toBe(K.id);
    const [log] = await auditRows("user.unlink_line");
    expect(log).toMatchObject({ actorId: K.id, targetId: f.B.id, details: { lineDisplayName: "B", sessionsEnded: 1 } });

    // ยกเลิกซ้ำได้ 409 (ยังไม่ได้เชื่อม LINE)
    const again = await unlinkRoute(post(), ctx(f.B.id));
    expect(again.status).toBe(409);
  });

  it("ยกเลิกของตัวเองจากหน้าแอดมินไม่ได้ (ใช้หน้าบัญชีแทน)", async () => {
    await getDb().update(users).set({ lineUserId: "U-line-k" }).where(eq(users.id, K.id));
    await expectAppError(unlinkUserLine(K, K.id), 403);
  });
});

describe("ปิด/เปิดการใช้งาน (แทนการลบ)", () => {
  it("ปิดแล้วออกจากระบบทันที ล้างรหัสที่ค้าง และเปิดกลับได้ ทุกครั้งมีบันทึก", async () => {
    await issueLinkCode(K, f.B.id);
    await loginAs(f.B);
    expect((await readSessionUser())?.id).toBe(f.B.id);

    const r = await setUserActive(K, f.B.id, { active: false });
    expect(r.changed).toBe(true);
    expect(await reloadUser(f.B)).toMatchObject({ active: false, linkCodeHash: null });
    expect(await readSessionUser()).toBeNull();
    expect(await getDb().select().from(sessions).where(eq(sessions.userId, f.B.id))).toHaveLength(0);

    await setUserActive(K, f.B.id, { active: true });
    expect((await reloadUser(f.B)).active).toBe(true);
    const actions = (await listAdminLog(K, { target: { type: "user", id: f.B.id } })).map((l) => l.action);
    expect(actions).toEqual(["user.reactivate", "user.deactivate", "user.link_code"]);
    expect((await listAdminLog(K))[0].actor?.fullName).toBe("คุณเค แอดมิน");
  });
});
