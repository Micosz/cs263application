import { Avatar, StateCard, TopBar } from "@/components/bits";
import { AuditList } from "@/components/AuditList";
import { Icon } from "@/components/Icon";
import { requireAdmin } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { getUserForAdmin, listDepartmentsForAdmin, ROLE_LABELS } from "@/services/admin";
import { listAdminLog } from "@/services/audit";
import { UserForm } from "../UserForm";
import { ActiveToggle, LineActions } from "./UserActions";

export const metadata = { title: "ผู้ใช้" };

/** รายละเอียดผู้ใช้: เชื่อม LINE, แก้ไขข้อมูล/บทบาท, ปิดการใช้งาน และบันทึกของผู้ใช้นี้ */
export default async function AdminUserPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const admin = await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  let u: Awaited<ReturnType<typeof getUserForAdmin>>;
  try {
    u = await getUserForAdmin(admin, id);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    return (
      <>
        <TopBar title="ผู้ใช้" back="/admin/users" />
        <StateCard title="ไม่พบผู้ใช้" message={e.message} action={{ href: "/admin/users", label: "กลับไปรายชื่อผู้ใช้" }} />
      </>
    );
  }
  const [departments, log] = await Promise.all([
    listDepartmentsForAdmin(admin),
    listAdminLog(admin, { target: { type: "user", id: u.id }, limit: 50 }),
  ]);
  const isSelf = u.id === admin.id;
  const target = { id: u.id, fullName: u.fullName, username: u.username };

  return (
    <>
      <TopBar title={u.fullName} back="/admin/users" />
      <div className="content">
        {sp.created ? (
          <div className="alert ok" role="status">
            <Icon name="check" size={19} color="var(--green)" />
            <span>
              <strong>เพิ่มผู้ใช้แล้ว</strong>ออกรหัสเชื่อมบัญชีแล้วส่งให้เจ้าของบัญชี เพื่อเข้าสู่ระบบด้วย LINE ครั้งแรก
            </span>
          </div>
        ) : null}
        <div className="desk-2 pad" style={{ paddingTop: 14 }}>
          <div className="stack" style={{ gap: 12 }}>
            <div className="card identity">
              <Avatar person={u} size={56} />
              <div>
                <b>{u.fullName}</b>
                <span className="meta">
                  {[u.position, u.departmentName].filter(Boolean).join(", ")}
                </span>
                <span className="mono">{u.username}</span>
                <span className="tags">
                  <span className={`tag${u.role === "admin" ? " admin" : ""}`}>{ROLE_LABELS[u.role]}</span>
                  {u.active ? null : <span className="tag off">ปิดการใช้งาน</span>}
                  {isSelf ? <span className="tag">คุณ</span> : null}
                </span>
              </div>
            </div>

            <div className="card">
              <div className="kv last">
                <span className="k-icon"><Icon name="chat" /></span>
                <span className="kv-main">
                  <span>LINE</span>
                  {u.hasLine ? (
                    <span className="sub tone-ok">
                      เชื่อมกับ {u.lineDisplayName ?? "LINE"} แล้ว
                      {u.lineLinkedAt ? ` เมื่อ ${fmtDate(u.lineLinkedAt)}` : ""}
                    </span>
                  ) : (
                    <span className="sub tone-warn">ยังไม่เชื่อม LINE</span>
                  )}
                  {u.codePending && u.linkCodeExpiresAt ? (
                    <span className="sub tone-info">
                      มีรหัสที่ยังไม่ได้ใช้ หมดอายุ {fmtDateTime(u.linkCodeExpiresAt)}
                    </span>
                  ) : null}
                </span>
              </div>
              <LineActions
                user={target}
                hasLine={u.hasLine}
                lineDisplayName={u.lineDisplayName}
                codePending={u.codePending}
                active={u.active}
                isSelf={isSelf}
              />
            </div>

            <div className="card">
              <div className="kv last">
                <span className="k-icon"><Icon name="user" /></span>
                <span className="kv-main">
                  <span>สถานะบัญชี</span>
                  <span className={`sub ${u.active ? "tone-ok" : "muted"}`}>
                    {u.active ? "ใช้งานอยู่" : "ปิดการใช้งาน เข้าสู่ระบบไม่ได้"}
                  </span>
                  <span className="sub muted">รับผิดชอบครุภัณฑ์ {u.assetCount} ชิ้น</span>
                </span>
              </div>
              <ActiveToggle user={target} active={u.active} isSelf={isSelf} assetCount={u.assetCount} />
            </div>
          </div>

          <div>
            <h2 className="section-title admin-form-title">ข้อมูลผู้ใช้</h2>
            <UserForm
              userId={u.id}
              isSelf={isSelf}
              departments={departments.map((d) => ({ id: d.id, name: d.name }))}
              initial={{
                username: u.username,
                fullName: u.fullName,
                position: u.position,
                departmentId: u.departmentId,
                role: u.role,
              }}
            />
          </div>
        </div>

        <h2 className="section-title strong">บันทึกของผู้ใช้นี้</h2>
        <AuditList rows={log} showTarget={false} empty="ยังไม่มีการเปลี่ยนแปลงจากหน้าผู้ดูแลระบบ" />
      </div>
    </>
  );
}
