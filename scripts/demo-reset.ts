/**
 * รีเซ็ตเป็นข้อมูลเดโม (ชั้น 1 ห้องส่วนกลาง, ชั้น 2 ห้องพักอาจารย์, user1-user8 ถือคนละ 6-10 ชิ้น, user1 เป็นผู้ดูแลระบบ)
 *   npm run demo-reset            ล้างครุภัณฑ์/คำขอ/ทบทวน แต่ user1-user8 ยังผูก LINE เดิม (เหมือนปุ่มในหน้าแอดมิน)
 *   npm run demo-reset -- --all   ล้างทุกอย่างรวมผู้ใช้ แล้วออกรหัสเชื่อม LINE ให้ user1 (ผู้ดูแลระบบ)
 * ฐานข้อมูลจริงต้องใส่ SEED_CONFIRM=yes
 */
import { assertSafeTarget } from "./_env";
import { closeDb } from "../src/db";
import { DEMO_ADMIN, resetDemoData } from "../src/services/demo-data";

async function main() {
  const all = process.argv.includes("--all");
  assertSafeTarget(all ? "ล้างข้อมูลทั้งหมด" : "รีเซ็ตข้อมูลเดโม");
  const r = await resetDemoData({ keepUsers: !all });
  console.log(`รีเซ็ตแล้ว: ผู้ใช้ ${r.users} คน, ห้อง ${r.rooms} ห้อง, ครุภัณฑ์ ${r.assets} ชิ้น`);
  if (r.adminCode) console.log(`รหัสเชื่อม LINE ของ ${DEMO_ADMIN} (ผู้ดูแลระบบ): ${r.adminCode} (ใช้ได้ครั้งเดียว 7 วัน)`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(closeDb);
