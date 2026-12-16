import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/db";
import { assetEvents, assets, assetTypes, departments, rooms, users } from "@/db/schema";
import { Errors } from "@/lib/errors";
import { avatarFor } from "./admin";
import { logAdminAction, userLabel } from "./audit";

/** ชื่อผู้ใช้สำหรับบัญชีทดลอง: user1, user2, … */
export const SELF_SIGNUP_PREFIX = "user";
const SLOT_PATTERN = `^${SELF_SIGNUP_PREFIX}([0-9]+)$`;

/** บัญชีใหม่ที่ไม่มีบัญชีเตรียมไว้ ได้ครุภัณฑ์ตัวอย่างกี่ชิ้น */
const STARTER_COUNT = 3;
/** ประเภทที่ใช้ก่อนสำหรับครุภัณฑ์ตัวอย่าง (ถ้าไม่มีใช้ประเภทอื่นตามลำดับ) */
const PREFERRED_TYPES = ["laptop", "monitor", "chair", "desktop", "printer", "projector", "ups"];

/**
 * เปิดให้คนที่ล็อกอิน LINE แล้วแต่ยังไม่มีบัญชี เข้าใช้ได้ทันทีโดยไม่ต้องใช้รหัสจากผู้ดูแลระบบ
 * ปิดได้ด้วย LINE_SELF_SIGNUP=off (ใครเข้าได้ยังขึ้นกับ LINE Login channel: ถ้ายัง Developing ล็อกอินได้เฉพาะคนในแท็บ Roles)
 */
export const selfSignupEnabled = () => (process.env.LINE_SELF_SIGNUP ?? "on").toLowerCase() !== "off";

const slotNumber = sql<number>`substring(${users.username} from ${SLOT_PATTERN})::int`;

/**
 * ผูก LINE กับบัญชีทดลองว่างตัวถัดไป:
 * 1) มีบัญชี user1, user2, … ที่เตรียมไว้ (staff ยังเปิดใช้ ยังไม่ผูก LINE) → ใช้เลขน้อยสุด พร้อมครุภัณฑ์ที่ถืออยู่
 *    และเปลี่ยนชื่อที่แสดงเป็นชื่อ LINE
 * 2) ไม่มีเหลือ → สร้าง user<เลขถัดไป> ใหม่ พร้อมครุภัณฑ์ตัวอย่าง 3 ชิ้น
 * บันทึกใน admin_audit_log ทั้งสองกรณี
 */
export async function signUpWithLine(line: { sub: string; name: string }) {
  if (!selfSignupEnabled()) {
    throw Errors.forbidden("ระบบไม่เปิดให้สร้างบัญชีเอง กรุณาขอรหัสเชื่อมบัญชีจากผู้ดูแลระบบ");
  }
  return getDb().transaction(async (tx) => {
    // กันสองคนเข้าพร้อมกันแล้วได้บัญชีเดียวกัน
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('line_self_signup'))`);

    const [taken] = await tx.select({ id: users.id }).from(users).where(eq(users.lineUserId, line.sub));
    if (taken) {
      throw Errors.conflict("line_taken", "บัญชี LINE นี้เชื่อมกับผู้ใช้อื่นอยู่แล้ว ติดต่อผู้ดูแลระบบ");
    }
    const lineName = line.name.trim().slice(0, 100);

    const [slot] = await tx
      .select()
      .from(users)
      .where(
        and(
          sql`${users.username} ~ ${SLOT_PATTERN}`,
          eq(users.active, true),
          eq(users.role, "staff"),
          isNull(users.lineUserId),
          isNull(users.linkCodeHash),
        ),
      )
      .orderBy(slotNumber)
      .limit(1);
    if (slot) {
      const [u] = await tx
        .update(users)
        .set({
          fullName: lineName || slot.fullName,
          lineUserId: line.sub,
          lineDisplayName: line.name,
          lineLinkedAt: new Date(),
        })
        .where(eq(users.id, slot.id))
        .returning();
      await logAdminAction(tx, null, "user.self_signup", { type: "user", id: u.id, label: userLabel(u) }, {
        claimedSlot: true,
        fromName: slot.fullName,
      });
      return u;
    }

    const dept = await signupDepartment(tx);
    const [{ n }] = await tx
      .select({ n: sql<number>`coalesce(max(${slotNumber}), 0)::int` })
      .from(users);
    const u = await insertSlotUser(tx, n + 1, dept, {
      fullName: lineName || `ผู้ใช้ ${n + 1}`,
      lineUserId: line.sub,
      lineDisplayName: line.name,
      lineLinkedAt: new Date(),
    });
    const starter = await createDemoAssets(tx, u, STARTER_COUNT);
    await logAdminAction(tx, null, "user.self_signup", { type: "user", id: u.id, label: userLabel(u) }, {
      role: u.role,
      departmentId: u.departmentId,
      starterAssets: starter.map((a) => a.code),
    });
    return u;
  });
}

/**
 * เตรียมบัญชีทดลอง user<n> (ยังไม่ผูก LINE) พร้อมครุภัณฑ์ตัวอย่างตามจำนวนที่กำหนด — ใช้โดย npm run demo-slots
 * มีบัญชีนี้อยู่แล้วจะไม่แก้อะไร
 */
export async function createDemoSlot(n: number, assetCount: number) {
  return getDb().transaction(async (tx) => {
    const username = `${SELF_SIGNUP_PREFIX}${n}`;
    const [existing] = await tx.select().from(users).where(eq(users.username, username));
    if (existing) return { created: false as const, user: existing, assets: [] };
    const dept = await signupDepartment(tx);
    const u = await insertSlotUser(tx, n, dept, { fullName: `ผู้ใช้ทดลอง ${n}` });
    const made = await createDemoAssets(tx, u, assetCount);
    await logAdminAction(tx, null, "user.create", { type: "user", id: u.id, label: userLabel(u) }, {
      demoSlot: true,
      assets: made.map((a) => a.code),
    });
    return { created: true as const, user: u, assets: made };
  });
}

/** สาขาของบัญชีทดลอง: สาขาวิทยาการคอมพิวเตอร์ถ้ามี ไม่งั้นสาขาแรก */
async function signupDepartment(tx: DbOrTx) {
  const all = await tx.select().from(departments).orderBy(asc(departments.id));
  const dept = all.find((d) => d.name.includes("วิทยาการคอมพิวเตอร์")) ?? all[0];
  if (!dept) throw Errors.conflict("no_department", "ระบบยังไม่มีสาขา ให้ผู้ดูแลระบบตั้งค่าก่อน");
  return dept;
}

async function insertSlotUser(
  tx: DbOrTx,
  n: number,
  dept: { id: number },
  extra: Partial<typeof users.$inferInsert> & { fullName: string },
) {
  const username = `${SELF_SIGNUP_PREFIX}${n}`;
  const [bg, fg] = avatarFor(username);
  const [u] = await tx
    .insert(users)
    .values({ username, departmentId: dept.id, role: "staff", avatarBg: bg, avatarFg: fg, ...extra })
    .returning();
  return u;
}

/**
 * สร้างครุภัณฑ์ตัวอย่างใหม่ให้ผู้ใช้ (ไม่ดึงของผู้ใช้อื่น) เลข DEMO-<ชื่อผู้ใช้>-<ลำดับ>
 * วนประเภทและห้องที่เปิดใช้ในสาขาของผู้ใช้ บันทึกประวัติ "created" ถ้าไม่มีห้องหรือประเภทก็ข้าม
 */
async function createDemoAssets(tx: DbOrTx, u: { id: string; username: string; departmentId: number }, count: number) {
  if (count <= 0) return [];
  const roomList = await tx
    .select({ id: rooms.id })
    .from(rooms)
    .where(and(eq(rooms.departmentId, u.departmentId), eq(rooms.active, true)))
    .orderBy(asc(rooms.code));
  const typeList = await tx.select().from(assetTypes).orderBy(asc(assetTypes.sort), asc(assetTypes.key));
  if (!roomList.length || !typeList.length) return [];
  const rank = (k: string) => (PREFERRED_TYPES.includes(k) ? PREFERRED_TYPES.indexOf(k) : PREFERRED_TYPES.length);
  const types = [...typeList].sort((a, b) => rank(a.key) - rank(b.key));
  // เริ่มคนละห้อง/ประเภทตามชื่อผู้ใช้ ของแต่ละคนจึงไม่ซ้ำกันหมด
  const offset = Number(u.username.replace(/\D/g, "") || 0);

  const created = await tx
    .insert(assets)
    .values(
      Array.from({ length: count }, (_, i) => {
        const t = types[i % types.length];
        return {
          code: `DEMO-${u.username.toUpperCase()}-${i + 1}`,
          name: `${t.label} (ตัวอย่าง)`,
          typeKey: t.key,
          roomId: roomList[(offset + i) % roomList.length].id,
          custodianId: u.id,
        };
      }),
    )
    .onConflictDoNothing({ target: assets.code })
    .returning();
  if (created.length) {
    await tx.insert(assetEvents).values(
      created.map((a) => ({ assetId: a.id, kind: "created" as const, actorId: u.id, toRoomId: a.roomId, toUserId: u.id })),
    );
  }
  return created;
}
