import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/db";
import { users } from "@/db/schema";
import { sha256 } from "@/lib/crypto";
import { signPayload, verifyPayload } from "@/lib/crypto";
import { linkWithCode, normalizeLinkCode } from "@/services/account";
import { reloadUser, resetFixture, type Fixture } from "./fixtures";

let f: Fixture;
beforeEach(async () => {
  f = await resetFixture();
  await getDb()
    .update(users)
    .set({ linkCodeHash: sha256(normalizeLinkCode("ABCD-2345")), linkCodeExpiresAt: new Date(Date.now() + 3600_000) })
    .where(eq(users.id, f.C.id));
});
afterAll(closeDb);

describe("ผูก LINE กับบัญชีในระบบ", () => {
  it("รหัสถูก: ผูก LINE userId ที่ LINE ยืนยันแล้ว และใช้รหัสซ้ำไม่ได้", async () => {
    const r = await linkWithCode({ sub: "U-c-real", name: "C on LINE" }, { username: "c", code: "abcd2345" });
    expect(r.ok).toBe(true);
    const c = await reloadUser(f.C);
    expect(c).toMatchObject({ lineUserId: "U-c-real", lineDisplayName: "C on LINE", linkCodeHash: null });
    const again = await linkWithCode({ sub: "U-other", name: "x" }, { username: "c", code: "ABCD-2345" });
    expect(again.ok).toBe(false);
  });

  it("รหัสผิดนับจำนวนครั้ง และล็อกเมื่อผิดเกิน 5 ครั้ง", async () => {
    for (let i = 0; i < 5; i++) {
      const r = await linkWithCode({ sub: "U-x", name: "x" }, { username: "c", code: "WRONG-000" });
      expect(r.ok).toBe(false);
    }
    await expect(linkWithCode({ sub: "U-x", name: "x" }, { username: "c", code: "ABCD-2345" })).rejects.toThrow("ขอรหัสใหม่");
  });

  it("LINE เดียวผูกได้กับผู้ใช้คนเดียว", async () => {
    const r = await linkWithCode({ sub: "U-line-a", name: "A" }, { username: "c", code: "ABCD-2345" });
    expect(r.ok).toBe(false);
  });

  it("cookie ชั่วคราวที่เซ็นแล้วแก้ไขไม่ได้", () => {
    const t = signPayload({ sub: "U1" }, 60);
    expect(verifyPayload<{ sub: string }>(t)?.sub).toBe("U1");
    const [body, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "U2", exp: 9e9 })).toString("base64url");
    expect(verifyPayload(`${forged}.${sig}`)).toBeNull();
    expect(verifyPayload(`${body}.x${sig}`)).toBeNull();
  });
});

describe("สร้างบัญชีเองจาก LINE", () => {
  it("ได้ชื่อผู้ใช้ว่างตัวถัดไป ผูก LINE ทันที เป็น staff และบันทึก audit", async () => {
    const { signUpWithLine } = await import("@/services/self-signup");
    const { adminAuditLog } = await import("@/db/schema");
    const u1 = await signUpWithLine({ sub: "U-new-1", name: "เพื่อน หนึ่ง" });
    expect(u1).toMatchObject({ username: "user1", fullName: "เพื่อน หนึ่ง", role: "staff", lineUserId: "U-new-1" });
    await getDb().insert(users).values({ username: "user7", fullName: "x", departmentId: u1.departmentId, lineUserId: "U-x7" });
    const u2 = await signUpWithLine({ sub: "U-new-2", name: "" });
    expect(u2).toMatchObject({ username: "user8", fullName: "ผู้ใช้ 8" });
    const { assets: assetsT, assetEvents } = await import("@/db/schema");
    const mine = await getDb().select().from(assetsT).where(eq(assetsT.custodianId, u1.id));
    expect(mine.map((a) => a.code).sort()).toEqual(["DEMO-USER1-1", "DEMO-USER1-2", "DEMO-USER1-3"]);
    expect(mine.every((a) => [f.r101.id, f.r102.id].includes(a.roomId) && a.typeKey === "laptop")).toBe(true);
    const ev = await getDb().select().from(assetEvents).where(eq(assetEvents.actorId, u1.id));
    expect(ev).toHaveLength(3);
    const logs = await getDb().select().from(adminAuditLog);
    expect(logs.filter((l) => l.action === "user.self_signup")).toHaveLength(2);
  });

  it("LINE ที่ผูกแล้วสร้างบัญชีซ้ำไม่ได้ และสมัครพร้อมกันได้ชื่อไม่ซ้ำ", async () => {
    const { signUpWithLine } = await import("@/services/self-signup");
    await expect(signUpWithLine({ sub: "U-line-a", name: "A" })).rejects.toThrow("เชื่อมกับผู้ใช้อื่น");
    const all = await Promise.all([1, 2, 3].map((i) => signUpWithLine({ sub: `U-p-${i}`, name: `P${i}` })));
    expect(new Set(all.map((u) => u.username))).toEqual(new Set(["user1", "user2", "user3"]));
  });

  it("ใช้บัญชีทดลองที่เตรียมไว้ก่อน (เลขน้อยสุด) พร้อมของที่ถืออยู่ แล้วค่อยสร้างใหม่", async () => {
    const { createDemoSlot, signUpWithLine } = await import("@/services/self-signup");
    const { assets: assetsT } = await import("@/db/schema");
    const s2 = await createDemoSlot(2, 5);
    const s1 = await createDemoSlot(1, 2);
    expect(s2.assets).toHaveLength(5);
    expect((await createDemoSlot(1, 9)).created).toBe(false);

    const first = await signUpWithLine({ sub: "U-f1", name: "เพื่อน ก" });
    expect(first).toMatchObject({ id: s1.user.id, username: "user1", fullName: "เพื่อน ก", lineUserId: "U-f1" });
    const second = await signUpWithLine({ sub: "U-f2", name: "เพื่อน ข" });
    expect(second.id).toBe(s2.user.id);
    const held = await getDb().select().from(assetsT).where(eq(assetsT.custodianId, second.id));
    expect(held).toHaveLength(5);
    const third = await signUpWithLine({ sub: "U-f3", name: "เพื่อน ค" });
    expect(third.username).toBe("user3");
  });

  it("ปิดได้ด้วย LINE_SELF_SIGNUP=off", async () => {
    const { signUpWithLine } = await import("@/services/self-signup");
    process.env.LINE_SELF_SIGNUP = "off";
    try {
      await expect(signUpWithLine({ sub: "U-z", name: "Z" })).rejects.toThrow("ไม่เปิดให้สร้างบัญชีเอง");
    } finally {
      delete process.env.LINE_SELF_SIGNUP;
    }
  });
});
