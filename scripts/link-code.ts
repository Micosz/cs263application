/**
 * ออกรหัสเชื่อมบัญชี LINE แบบใช้ครั้งเดียวให้ผู้ใช้ (อายุ 7 วัน) — ทางเลือกแทนปุ่มในหน้า /admin/users
 *   npm run link-code -- aree.s
 * ผู้ใช้เปิดเว็บ → เข้าสู่ระบบด้วย LINE → กรอกชื่อผู้ใช้ TU + รหัสนี้ที่หน้า "เชื่อม LINE กับบัญชีของคุณ"
 */
import "./_env";
import { eq } from "drizzle-orm";
import { closeDb, getDb } from "../src/db";
import { users } from "../src/db/schema";
import { LINK_CODE_DAYS, writeLinkCode } from "../src/services/account";
import { logAdminAction, userLabel } from "../src/services/audit";

async function main() {
  const username = process.argv[2]?.trim().toLowerCase();
  if (!username) {
    console.error("ใช้: npm run link-code -- <ชื่อผู้ใช้ TU>");
    process.exit(1);
  }
  const result = await getDb().transaction(async (tx) => {
    const [u] = await tx.select().from(users).where(eq(users.username, username)).for("update");
    if (!u) return { error: `ไม่พบผู้ใช้ ${username}` };
    if (!u.active) return { error: `ผู้ใช้ ${username} ถูกปิดการใช้งานอยู่ เปิดการใช้งานในหน้า /admin/users ก่อน` };
    const { code, expiresAt } = await writeLinkCode(tx, u.id);
    // actor = null คือทำผ่านสคริปต์ (ไม่บันทึกตัวรหัส)
    await logAdminAction(tx, null, "user.link_code", { type: "user", id: u.id, label: userLabel(u) }, {
      expiresAt: expiresAt.toISOString(),
      via: "script",
    });
    return { code, fullName: u.fullName };
  });
  if ("error" in result) {
    console.error(result.error);
    process.exitCode = 1;
    return;
  }
  console.log(`รหัสเชื่อมบัญชีของ ${result.fullName} (${username}): ${result.code}`);
  console.log(`ใช้ได้ครั้งเดียว ภายใน ${LINK_CODE_DAYS} วัน`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(closeDb);
