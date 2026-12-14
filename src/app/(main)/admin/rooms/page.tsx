import Link from "next/link";
import { TopBar } from "@/components/bits";
import { Icon } from "@/components/Icon";
import { RoomBadge } from "@/components/RoomSign";
import { requireAdmin } from "@/lib/auth";
import { ADMIN_ROOM_FILTERS, listRoomsForAdmin, type AdminRoomFilter } from "@/services/admin-rooms";

export const metadata = { title: "ห้อง" };

const FILTERS: [AdminRoomFilter | "", string][] = [["", "ทั้งหมด"], ...Object.entries(ADMIN_ROOM_FILTERS)] as [
  AdminRoomFilter | "",
  string,
][];

/** รายการห้องทุกสาขา: เลขห้อง ชื่อ สาขา จำนวนครุภัณฑ์ และสถานะการใช้งาน */
export default async function AdminRoomsPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const filter = sp.f && sp.f in ADMIN_ROOM_FILTERS ? (sp.f as AdminRoomFilter) : undefined;
  const rows = await listRoomsForAdmin(admin, filter);

  return (
    <>
      <TopBar
        title="ห้อง"
        back="/admin"
        right={
          <Link href="/admin/rooms/new" className="btn-outline-red">
            เพิ่มห้อง
          </Link>
        }
      />
      <div className="content">
        <div className="chips" role="group" aria-label="กรองห้อง">
          {FILTERS.map(([id, label]) => (
            <Link
              key={id}
              href={id ? `/admin/rooms?f=${id}` : "/admin/rooms"}
              className="chip"
              aria-pressed={(filter ?? "") === id}
              replace
              scroll={false}
            >
              {label}
            </Link>
          ))}
        </div>

        <p className="section-title">{rows.length} ห้อง</p>
        <div className="list">
          <div className="table-head room-cols" aria-hidden="true">
            <span />
            <span>ห้อง / สาขา</span>
            <span>ครุภัณฑ์</span>
            <span>สถานะ</span>
            <span />
          </div>
          {rows.map((r) => (
            <Link key={r.id} href={`/admin/rooms/${r.id}`} className="item room-row">
              <RoomBadge code={r.code} />
              <span className="item-body room-main">
                <span className="item-title">
                  ห้อง {r.code}
                  {!r.active ? <span className="tag off mobile-only">ปิดการใช้งาน</span> : null}
                </span>
                {r.name ? <span className="meta">{r.name}</span> : null}
                <span className="meta room-dept">{r.departmentName}</span>
              </span>
              <span className="meta room-count">{r.assetCount} รายการ</span>
              <span className="room-status desk-only">
                {r.active ? <span className="tag ok">ใช้งานอยู่</span> : <span className="tag off">ปิดการใช้งาน</span>}
              </span>
              <Icon name="chevronRight" size={18} color="var(--muted)" />
            </Link>
          ))}
          {!rows.length ? <p className="empty">ไม่มีห้องในกลุ่มนี้</p> : null}
        </div>
      </div>
    </>
  );
}
