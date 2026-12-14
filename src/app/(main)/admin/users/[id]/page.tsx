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
          <div className="alert ok" role="status" style={{ margin: "12px 16px 0" }}>
            <Icon name="check" size={19} color="#2F7A3A" />
            <span>
              <strong>เพิ่มผู้ใช้แล้ว</strong>ออกรหัสเชื่อมบัญชีแล้วส่งให้เจ้าของบัญชี เพื่อเข้าสู่ระบบด้วย LINE ครั้งแรก
            </span>
          </div>
        ) : null}
        <div className="desk-2 pad" style={{ paddingTop: 12 }}>
          <div className="stack" style={{ gap: 12 }}>
            <div className="card" style={{ padding: 16, display: "flex", alignItems: "center", gap: 14 }}>
              <Avatar person={u} size={56} />
              <div style={{ display: "flex", flexDirection: "column", gap: 2, lineHeight: 1.4, minWidth: 0 }}>
                <span style={{ fontSize: 18, fontWeight: 700, overflowWrap: "anywhere" }}>{u.fullName}</span>
                <span style={{ fontSize: 14 }} className="muted">
                  {[u.position, u.departmentName].filter(Boolean).join(", ")}
                </span>
                <span className="mono" style={{ fontSize: 12.5 }}>{u.username}</span>
                <span style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                  <span className={`tag${u.role === "admin" ? " admin" : ""}`}>{ROLE_LABELS[u.role]}</span>
                  {u.active ? null : <span className="tag off">ปิดการใช้งาน</span>}
                  {isSelf ? <span className="tag">คุณ</span> : null}
                </span>
              </div>
            </div>

            <div className="card">
              <div className="kv" style={{ minHeight: 60, borderBottom: 0 }}>
                <span className="k-icon" style={{ width: "auto" }}><Icon name="chat" /></span>
                <span style={{ flex: 1, display: "flex", flexDirection: "column", lineHeight: 1.4, minWidth: 0 }}>
                  <span style={{ fontSize: 16 }}>LINE</span>
                  {u.hasLine ? (
                    <span style={{ fontSize: 13.5, fontWeight: 600, overflowWrap: "anywhere" }} className="tone-ok">
                      เชื่อมกับ {u.lineDisplayName ?? "LINE"} แล้ว
                      {u.lineLinkedAt ? ` เมื่อ ${fmtDate(u.lineLinkedAt)}` : ""}
                    </span>
                  ) : (
                    <span style={{ fontSize: 13.5, fontWeight: 600 }} className="tone-warn">ยังไม่เชื่อม LINE</span>
                  )}
                  {u.codePending && u.linkCodeExpiresAt ? (
                    <span style={{ fontSize: 13.5 }} className="tone-info">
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
              <div className="kv" style={{ minHeight: 60, borderBottom: 0 }}>
                <span className="k-icon" style={{ width: "auto" }}><Icon name="user" /></span>
                <span style={{ flex: 1, display: "flex", flexDirection: "column", lineHeight: 1.4 }}>
                  <span style={{ fontSize: 16 }}>สถานะบัญชี</span>
                  <span style={{ fontSize: 13.5, fontWeight: 600 }} className={u.active ? "tone-ok" : "muted"}>
                    {u.active ? "ใช้งานอยู่" : "ปิดการใช้งาน เข้าสู่ระบบไม่ได้"}
                  </span>
                  <span style={{ fontSize: 13.5 }} className="muted">รับผิดชอบครุภัณฑ์ {u.assetCount} ชิ้น</span>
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
