import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { departments, users } from "@/db/schema";
import { Errors } from "@/lib/errors";
import { avatarFor } from "./admin";
import { logAdminAction, userLabel } from "./audit";

/** ชื่อผู้ใช้ที่ระบบออกให้เอง: user1, user2, … */
export const SELF_SIGNUP_PREFIX = "user";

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
    await logAdminAction(tx, null, "user.self_signup", { type: "user", id: u.id, label: userLabel(u) }, {
      role: u.role,
      departmentId: u.departmentId,
    });
    return u;
  });
}
