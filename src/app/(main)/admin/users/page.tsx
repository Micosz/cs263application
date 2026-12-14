import Link from "next/link";
import { Avatar, TopBar } from "@/components/bits";
import { requireAdmin } from "@/lib/auth";
import { ADMIN_USER_FILTERS, listUsersForAdmin, ROLE_LABELS, type AdminUserFilter } from "@/services/admin";
import { LineStatus } from "./LineStatus";

export const metadata = { title: "ผู้ใช้" };

const FILTERS: [AdminUserFilter | "", string][] = [["", "ทั้งหมด"], ...Object.entries(ADMIN_USER_FILTERS)] as [
  AdminUserFilter | "",
  string,
][];

/** รายชื่อผู้ใช้ทั้งหมด: ชื่อผู้ใช้ TU ชื่อ-นามสกุล ตำแหน่ง สาขา บทบาท และสถานะ LINE */
export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const filter = sp.f && sp.f in ADMIN_USER_FILTERS ? (sp.f as AdminUserFilter) : undefined;
  const rows = await listUsersForAdmin(admin, filter);

  return (
    <>
      <TopBar
        title="ผู้ใช้"
        back="/admin"
        right={
          <Link href="/admin/users/new" className="btn-outline-red">
            เพิ่มผู้ใช้
          </Link>
        }
      />
      <div className="content">
        <div className="chips" role="group" aria-label="กรองผู้ใช้">
          {FILTERS.map(([id, label]) => (
            <Link
              key={id}
              href={id ? `/admin/users?f=${id}` : "/admin/users"}
              className="chip"
              aria-pressed={(filter ?? "") === id}
              replace
              scroll={false}
            >
              {label}
            </Link>
          ))}
        </div>

        <p className="section-title">{rows.length} คน</p>
        <div className="list">
          <div className="table-head user-cols" aria-hidden="true">
            <span />
            <span>ผู้ใช้</span>
            <span>ตำแหน่ง / สาขา</span>
            <span>บทบาท</span>
            <span>LINE</span>
          </div>
          {rows.map((u) => (
            <Link key={u.id} href={`/admin/users/${u.id}`} className="item user-row">
              <Avatar person={u} size={44} />
              <span className="item-body user-main">
                <span style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
                  <span className="item-title">
                    {u.fullName}
                    {u.role === "admin" ? <span className="tag admin mobile-only">{ROLE_LABELS.admin}</span> : null}
                    {!u.active ? <span className="tag off mobile-only">ปิดการใช้งาน</span> : null}
                  </span>
                  <span className="mono">{u.username}</span>
                </span>
                <span className="meta user-pos">
                  {[u.position, u.departmentName].filter(Boolean).join(", ")}
                </span>
              </span>
              <span className="user-role desk-only">
                <span className={`tag${u.role === "admin" ? " admin" : ""}`}>{ROLE_LABELS[u.role]}</span>
                {!u.active ? <span className="tag off">ปิดการใช้งาน</span> : null}
              </span>
              <LineStatus user={u} />
            </Link>
          ))}
          {!rows.length ? <p className="empty">ไม่มีผู้ใช้ในกลุ่มนี้</p> : null}
        </div>
      </div>
    </>
  );
}
