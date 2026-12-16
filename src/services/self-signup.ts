import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { assetEvents, assets, assetTypes, departments, rooms, users } from "@/db/schema";
import { Errors } from "@/lib/errors";
import { avatarFor } from "./admin";
import { logAdminAction, userLabel } from "./audit";

/** ชื่อผู้ใช้ที่ระบบออกให้เอง: user1, user2, … */
export const SELF_SIGNUP_PREFIX = "user";

/** ครุภัณฑ์ตัวอย่างที่สร้างให้ผู้ใช้ใหม่ถือไว้ทดลองส่งต่อ/ทบทวน (ใช้ประเภทเหล่านี้ก่อน ถ้าไม่มีใช้ประเภทแรก ๆ แทน) */
const STARTER_TYPES = ["laptop", "monitor", "chair"];
const STARTER_COUNT = 3;

/**
 * เปิดให้คนที่ล็อกอิน LINE แล้วแต่ยังไม่มีบัญชี สร้างบัญชีเองได้ทันทีโดยไม่ต้องใช้รหัสจากผู้ดูแลระบบ
 * ปิดได้ด้วย LINE_SELF_SIGNUP=off (ใครเข้าได้ยังขึ้นกับ LINE Login channel: ถ้ายัง Developing ล็อกอินได้เฉพาะคนในแท็บ Roles)
 */
export const selfSignupEnabled = () => (process.env.LINE_SELF_SIGNUP ?? "on").toLowerCase() !== "off";

/**
 * สร้างผู้ใช้ใหม่ (staff) ด้วยชื่อผู้ใช้ว่างตัวถัดไป เช่น มี user1-user5 แล้ว คนต่อไปได้ user6
 * ชื่อที่แสดงใช้ชื่อ LINE แก้ภายหลังได้ที่หน้าแอดมิน ผูก LINE ให้ทันที และบันทึกใน admin_audit_log
 */
export async function signUpWithLine(line: { sub: string; name: string }) {
  if (!selfSignupEnabled()) {
    throw Errors.forbidden("ระบบไม่เปิดให้สร้างบัญชีเอง กรุณาขอรหัสเชื่อมบัญชีจากผู้ดูแลระบบ");
  }
  return getDb().transaction(async (tx) => {
    // กันสองคนสมัครพร้อมกันแล้วได้ชื่อผู้ใช้เดียวกัน
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('line_self_signup'))`);

    const [taken] = await tx.select().from(users).where(eq(users.lineUserId, line.sub));
    if (taken) {
      throw Errors.conflict("line_taken", "บัญชี LINE นี้เชื่อมกับผู้ใช้อื่นอยู่แล้ว ติดต่อผู้ดูแลระบบ");
    }

    const [dept] = await tx.select({ id: departments.id }).from(departments).orderBy(asc(departments.id)).limit(1);
    if (!dept) throw Errors.conflict("no_department", "ระบบยังไม่มีสาขา ให้ผู้ดูแลระบบตั้งค่าก่อน");

    const [{ n }] = await tx
      .select({
        n: sql<number>`coalesce(max(substring(${users.username} from ${`^${SELF_SIGNUP_PREFIX}([0-9]+)$`})::int), 0)::int`,
      })
      .from(users);
    const username = `${SELF_SIGNUP_PREFIX}${n + 1}`;
    const fullName = line.name.trim().slice(0, 100) || `ผู้ใช้ ${n + 1}`;
    const [bg, fg] = avatarFor(username);
    const [u] = await tx
      .insert(users)
      .values({
        username,
        fullName,
        departmentId: dept.id,
        role: "staff",
        avatarBg: bg,
        avatarFg: fg,
        lineUserId: line.sub,
        lineDisplayName: line.name,
        lineLinkedAt: new Date(),
      })
      .returning();
    const starter = await createStarterAssets(tx, u);
    await logAdminAction(tx, null, "user.self_signup", { type: "user", id: u.id, label: userLabel(u) }, {
      role: u.role,
      departmentId: u.departmentId,
      starterAssets: starter.map((a) => a.code),
    });
    return u;
  });
}

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

/**
 * สร้างครุภัณฑ์ตัวอย่างใหม่ให้ผู้ใช้ที่สมัครเอง (ไม่ดึงของผู้ใช้อื่นมา) อยู่ห้องแรกที่เปิดใช้ในสาขาของผู้ใช้
 * เลขครุภัณฑ์ DEMO-<ชื่อผู้ใช้>-<ลำดับ> บันทึกประวัติ "created" โดยผู้ใช้คนนั้น ถ้าไม่มีห้องหรือประเภทก็ข้าม
 */
async function createStarterAssets(tx: Tx, u: { id: string; username: string; departmentId: number }) {
  const [room] = await tx
    .select({ id: rooms.id })
    .from(rooms)
    .where(and(eq(rooms.departmentId, u.departmentId), eq(rooms.active, true)))
    .orderBy(asc(rooms.code))
    .limit(1);
  if (!room) return [];
  const preferred = await tx.select().from(assetTypes).where(inArray(assetTypes.key, STARTER_TYPES));
  const types = preferred.length
    ? STARTER_TYPES.flatMap((k) => preferred.filter((t) => t.key === k))
    : await tx.select().from(assetTypes).orderBy(asc(assetTypes.sort), asc(assetTypes.key)).limit(STARTER_COUNT);
  if (!types.length) return [];
  const created = await tx
    .insert(assets)
    .values(
      Array.from({ length: STARTER_COUNT }, (_, i) => {
        const t = types[i % types.length];
        return {
          code: `DEMO-${u.username.toUpperCase()}-${i + 1}`,
          name: `${t.label} (ตัวอย่าง)`,
          typeKey: t.key,
          roomId: room.id,
          custodianId: u.id,
        };
      }),
    )
    .onConflictDoNothing({ target: assets.code })
    .returning();
  if (created.length) {
    await tx.insert(assetEvents).values(
      created.map((a) => ({ assetId: a.id, kind: "created" as const, actorId: u.id, toRoomId: room.id, toUserId: u.id })),
    );
  }
  return created;
}
