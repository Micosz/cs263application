import { TopBar } from "@/components/bits";
import { requireAdmin } from "@/lib/auth";
import { DEMO_USERNAMES, demoResetEnabled } from "@/services/demo-data";
import { DemoResetForm } from "./DemoResetForm";

export const metadata = { title: "รีเซ็ตข้อมูลเดโม" };

export default async function DemoResetPage() {
  const admin = await requireAdmin();
  const allowed = demoResetEnabled() && DEMO_USERNAMES.includes(admin.username);
  return (
    <>
      <TopBar title="รีเซ็ตข้อมูลเดโม" back="/admin" />
      <div className="content narrow">
        <div className="card pad16" style={{ marginTop: 14 }}>
          <p style={{ margin: 0 }}>ใช้หลังเดโมเสร็จ เพื่อเริ่มเล่นใหม่จากสภาพตั้งต้น</p>
          <ul style={{ margin: "10px 0 0", paddingLeft: 20 }}>
            <li>ครุภัณฑ์ ห้อง ประเภท กลับเป็นชุดเดิม (ชั้น 1 ห้องส่วนกลาง 3 ห้อง, ชั้น 2 ห้องพักอาจารย์ 7 ห้อง)</li>
            <li>ล้างคำขอส่งต่อ ผลทบทวน การแจ้งเตือน ประวัติ และบันทึกแอดมิน</li>
            <li>เปิดรอบทบทวนเดโมใหม่ให้ลองทบทวนได้ทันที</li>
            <li>{DEMO_USERNAMES[0]}–{DEMO_USERNAMES.at(-1)} ยังผูก LINE และใช้ชื่อเดิม ไม่ต้องเข้าใหม่ บัญชีอื่นจะถูกลบ</li>
          </ul>
        </div>
        {allowed ? (
          <DemoResetForm />
        ) : (
          <p className="note" style={{ marginTop: 14 }}>
            {demoResetEnabled()
              ? `รีเซ็ตได้จากบัญชี ${DEMO_USERNAMES[0]}–${DEMO_USERNAMES.at(-1)} ที่เป็นผู้ดูแลระบบเท่านั้น`
              : "ปิดการรีเซ็ตข้อมูลเดโมไว้ (DEMO_RESET=off)"}
          </p>
        )}
      </div>
    </>
  );
}
