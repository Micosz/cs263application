import Link from "next/link";
import { StateCard, TopBar } from "@/components/bits";
import { AuditList } from "@/components/AuditList";
import { Icon } from "@/components/Icon";
import { RoomBadge } from "@/components/RoomSign";
import { requireAdmin } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { listDepartmentsForAdmin } from "@/services/admin";
import { getRoomForAdmin } from "@/services/admin-rooms";
import { listAdminLog } from "@/services/audit";
import { RoomForm } from "../RoomForm";
import { RoomActive } from "./RoomActive";

export const metadata = { title: "ห้อง" };

/** รายละเอียดห้อง: แก้ไข ปิด/เปิดการใช้งาน และบันทึกของห้องนี้ */
export default async function AdminRoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const admin = await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  let r: Awaited<ReturnType<typeof getRoomForAdmin>>;
  try {
    r = await getRoomForAdmin(admin, Number(id));
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    return (
      <>
        <TopBar title="ห้อง" back="/admin/rooms" />
        <StateCard title="ไม่พบห้อง" message={e.message} action={{ href: "/admin/rooms", label: "กลับไปรายการห้อง" }} />
      </>
    );
  }
  const [departments, log] = await Promise.all([
    listDepartmentsForAdmin(admin),
    listAdminLog(admin, { target: { type: "room", id: r.id }, limit: 50 }),
  ]);

  return (
    <>
      <TopBar title={`ห้อง ${r.code}`} back="/admin/rooms" />
      <div className="content">
        {sp.created ? (
          <div className="alert ok" role="status">
            <Icon name="check" size={19} color="var(--green)" />
            <span>
              <strong>เพิ่มห้องแล้ว</strong>เลือกห้องนี้ได้ตอนเพิ่มครุภัณฑ์ ย้ายห้อง และส่งต่อ
            </span>
          </div>
        ) : null}
        <div className="desk-2 pad" style={{ paddingTop: 14 }}>
          <div className="stack" style={{ gap: 12 }}>
            <div className="card identity">
              <RoomBadge code={r.code} large />
              <div>
                <b>{r.name || `ห้อง ${r.code}`}</b>
                <span className="meta">{r.departmentName}</span>
                <span className="tags">
                  {r.active ? <span className="tag ok">ใช้งานอยู่</span> : <span className="tag off">ปิดการใช้งาน</span>}
                </span>
              </div>
            </div>

            <div className="card">
              <Link href={`/admin/assets?room=${r.id}&status=all`} className="kv">
                <span className="k-icon"><Icon name="box" /></span>
                <span className="kv-main">
                  <span>ครุภัณฑ์ในห้องนี้ {r.assetCount} รายการ</span>
                  {r.disposedCount ? (
                    <span className="sub muted">จำหน่ายแล้ว {r.disposedCount} รายการ</span>
                  ) : null}
                </span>
                <Icon name="chevronRight" size={18} color="var(--muted)" />
              </Link>
              <div className="kv last">
                <span className="k-icon"><Icon name="pin" /></span>
                <span className="kv-main">
                  <span>สถานะห้อง</span>
                  <span className={`sub ${r.active ? "tone-ok" : "muted"}`}>
                    {r.active ? "ใช้งานอยู่ เลือกเป็นห้องปลายทางได้" : "ปิดการใช้งาน เลือกเป็นห้องปลายทางไม่ได้"}
                  </span>
                </span>
              </div>
              <RoomActive
                room={{ id: r.id, code: r.code }}
                active={r.active}
                assetCount={r.assetCount}
                pendingInCount={r.pendingInCount}
              />
            </div>
          </div>

          <div>
            <h2 className="section-title admin-form-title">ข้อมูลห้อง</h2>
            <RoomForm
              roomId={r.id}
              assetCount={r.assetCount}
              departments={departments.map((d) => ({ id: d.id, name: d.name }))}
              initial={{ code: r.code, name: r.name, departmentId: r.departmentId }}
            />
          </div>
        </div>

        <h2 className="section-title strong">บันทึกของห้องนี้</h2>
        <AuditList rows={log} showTarget={false} empty="ยังไม่มีการเปลี่ยนแปลงจากหน้าผู้ดูแลระบบ" />
      </div>
    </>
  );
}
