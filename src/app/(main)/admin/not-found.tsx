import { StateCard } from "@/components/bits";

/** ผู้ที่ไม่ใช่ผู้ดูแลระบบเปิดหน้าแอดมิน (requireAdmin เรียก notFound) — ไม่แสดงข้อมูลแอดมินใด ๆ */
export default function AdminNotFound() {
  return (
    <div className="content narrow">
      <StateCard
        title="ไม่พบหน้านี้"
        message="หน้านี้ไม่มีอยู่ หรือคุณไม่มีสิทธิ์เปิด"
        action={{ href: "/", label: "กลับหน้าหลัก" }}
      />
    </div>
  );
}
