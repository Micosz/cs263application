/**
 * เตรียมบัญชีทดลอง user1, user2, … (ยังไม่ผูก LINE) ให้แต่ละคนถือครุภัณฑ์ตัวอย่างไม่เท่ากัน
 * คนที่ล็อกอิน LINE แล้วกด "เข้าใช้งานเลย" จะได้บัญชีว่างเลขน้อยสุดพร้อมของที่ถืออยู่
 *   npm run demo-slots                 ค่าเริ่มต้น 6 บัญชี ถือ 4,2,5,3,6,1 ชิ้น
 *   npm run demo-slots -- 3 1 4 2      กำหนดจำนวนชิ้นของ user1, user2, … เอง
 * รันซ้ำได้ บัญชีที่มีอยู่แล้วจะไม่ถูกแก้ ฐานข้อมูลจริงต้องใส่ SEED_CONFIRM=yes
 */
import { assertSafeTarget } from "./_env";
import { closeDb } from "../src/db";
import { createDemoSlot } from "../src/services/self-signup";

async function main() {
  assertSafeTarget("เพิ่มบัญชีทดลอง");
  const args = process.argv.slice(2).map(Number);
  const counts = args.length ? args : [4, 2, 5, 3, 6, 1];
  if (counts.some((c) => !Number.isInteger(c) || c < 0 || c > 50)) {
    throw new Error("จำนวนชิ้นต้องเป็นจำนวนเต็ม 0-50");
  }
  for (const [i, count] of counts.entries()) {
    const r = await createDemoSlot(i + 1, count);
    console.log(
      r.created
        ? `สร้าง ${r.user.username} ถือ ${r.assets.length} ชิ้น`
        : `${r.user.username} มีอยู่แล้ว (${r.user.fullName}) ไม่ได้แก้`,
    );
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(closeDb);
