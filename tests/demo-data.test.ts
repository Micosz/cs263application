import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/db";
import { assets, reviewRounds, rooms, transferRequests, users } from "@/db/schema";
import { createTransfer } from "@/services/commands";
import { DEMO_USERNAMES, resetDemoByAdmin, resetDemoData } from "@/services/demo-data";
import { signUpWithLine } from "@/services/self-signup";
import { key, resetFixture } from "./fixtures";

beforeEach(async () => {
  await resetFixture();
});
afterAll(closeDb);

const count = async (q: Promise<unknown[]>) => (await q).length;

describe("ข้อมูลเดโม", () => {
  it("--all: เหลือ user1-user8 ยังไม่ผูก LINE, user1 เป็นแอดมินพร้อมรหัส, ชั้น 1: 3 ห้อง ชั้น 2: 7 ห้อง, คนละ 6-10 ชิ้น", async () => {
    const r = await resetDemoData({ keepUsers: false });
    expect(r.adminCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    const all = await getDb().select().from(users).orderBy(users.username);
    expect(all.map((u) => u.username).sort()).toEqual([...DEMO_USERNAMES].sort());
    expect(all.every((u) => u.lineUserId === null)).toBe(true);
    expect(all.filter((u) => u.role === "admin").map((u) => u.username)).toEqual(["user1"]);
    const roomList = await getDb().select().from(rooms);
    expect(roomList).toHaveLength(10);
    expect(roomList.filter((x) => x.code.startsWith("2"))).toHaveLength(7);
    for (const u of all) {
      const n = await count(getDb().select().from(assets).where(eq(assets.custodianId, u.id)));
      expect(n).toBeGreaterThanOrEqual(6);
      expect(n).toBeLessThanOrEqual(10);
    }
    expect(await count(getDb().select().from(reviewRounds))).toBe(1);
  });

  it("สมัครผ่าน LINE ได้ user2 ก่อน (ข้าม user1 ที่เป็นแอดมิน) พร้อมของ", async () => {
    await resetDemoData({ keepUsers: false });
    const u = await signUpWithLine({ sub: "U-friend", name: "เพื่อน" });
    expect(u.username).toBe("user2");
  });

  it("ปุ่มรีเซ็ต: ล้างคำขอและของที่เปลี่ยน แต่ user1-user8 ยังผูก LINE และชื่อเดิม และลบบัญชีอื่น", async () => {
    await resetDemoData({ keepUsers: false });
    const [admin] = await getDb()
      .update(users)
      .set({ lineUserId: "U-mark", fullName: "Mark" })
      .where(eq(users.username, "user1"))
      .returning();
    const u2 = await signUpWithLine({ sub: "U-f2", name: "เพื่อน 2" });
    const [a] = await getDb().select().from(assets).where(eq(assets.custodianId, u2.id)).limit(1);
    const [u3] = await getDb().select().from(users).where(eq(users.username, "user3"));
    await createTransfer(u2, { assetId: a.id, toUserId: u3.id, reason: "ลองส่ง", idempotencyKey: key() });
    await getDb().insert(users).values({ username: "extra", fullName: "x", departmentId: admin.departmentId });

    await expect(resetDemoByAdmin(admin, { confirm: "ไม่" })).rejects.toThrow("รีเซ็ต");
    const r = await resetDemoByAdmin(admin, { confirm: "รีเซ็ต" });
    expect(r.users).toBe(8);

    expect(await count(getDb().select().from(transferRequests))).toBe(0);
    const after = await getDb().select().from(users);
    expect(after.map((u) => u.username)).not.toContain("extra");
    expect(after.find((u) => u.username === "user1")).toMatchObject({ lineUserId: "U-mark", fullName: "Mark", role: "admin" });
    expect(after.find((u) => u.username === "user2")).toMatchObject({ lineUserId: "U-f2", fullName: "เพื่อน 2" });
    const again = await getDb().execute(sql`select count(*)::int as n from assets`);
    expect(again.rows[0]).toEqual({ n: r.assets });
  });
});
