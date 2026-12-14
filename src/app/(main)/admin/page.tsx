import Link from "next/link";
import { TopBar } from "@/components/bits";
import { AuditList } from "@/components/AuditList";
import { Icon, type IconName } from "@/components/Icon";
import { requireAdmin } from "@/lib/auth";
import { countUsersForAdmin } from "@/services/admin";
import { listAdminLog } from "@/services/audit";

export const metadata = { title: "ผู้ดูแลระบบ" };

/** หน้าแรกของผู้ดูแลระบบ: เมนูแต่ละส่วน + บันทึกการทำงานล่าสุด */
export default async function AdminHomePage() {
  // ตรวจสิทธิ์ทุกหน้า (layout ไม่ได้ render ใหม่ทุกครั้งที่เปลี่ยนหน้า)
  const admin = await requireAdmin();
  const [counts, log] = await Promise.all([countUsersForAdmin(admin), listAdminLog(admin, { limit: 30 })]);

  // ส่วนอื่นของหน้าแอดมิน (ห้อง ครุภัณฑ์ รอบทบทวน) เพิ่มรายการที่นี่
  const sections: { href: string; icon: IconName; title: string; sub: string }[] = [
    {
      href: "/admin/users",
      icon: "user",
      title: "ผู้ใช้และการเชื่อม LINE",
      sub: `ใช้งานอยู่ ${counts.active} คน, ยังไม่เชื่อม LINE ${counts.noLine} คน, ผู้ดูแลระบบ ${counts.admins} คน`,
    },
  ];

  return (
    <>
      <TopBar title="ผู้ดูแลระบบ" back="/account" />
      <div className="content narrow">
        <div className="list" style={{ marginTop: 16 }}>
          {sections.map((s) => (
            <Link key={s.href} href={s.href} className="item">
              <span className="k-icon admin-icon"><Icon name={s.icon} /></span>
              <span className="item-body">
                <span className="item-title">{s.title}</span>
                <span className="meta">{s.sub}</span>
              </span>
              <Icon name="chevronRight" size={18} color="#6B6B75" />
            </Link>
          ))}
        </div>

        <h2 className="section-title strong">บันทึกการทำงานล่าสุด</h2>
        <AuditList rows={log} empty="ยังไม่มีการเปลี่ยนแปลงจากหน้าผู้ดูแลระบบ" />
        {log.length >= 30 ? <p className="empty">แสดง 30 รายการล่าสุด</p> : null}
      </div>
    </>
  );
}
