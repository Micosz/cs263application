import Link from "next/link";
import { Avatar, StateCard, TopBar, typeImg } from "@/components/bits";
import { AuditList } from "@/components/AuditList";
import { Icon } from "@/components/Icon";
import { requireAdmin } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { fmtDate, roomLabel } from "@/lib/format";
import { getAssetForAdmin, listAssetFormOptions } from "@/services/admin-assets";
import { listAdminLog } from "@/services/audit";
import { AssetForm } from "../AssetForm";
import { AssetActions } from "./AssetActions";

export const metadata = { title: "ครุภัณฑ์" };

/** ครุภัณฑ์หนึ่งชิ้นสำหรับผู้ดูแลระบบ: แก้ไขข้อมูล ย้ายห้อง เปลี่ยนผู้รับผิดชอบ จำหน่ายออก และบันทึกแอดมิน */
export default async function AdminAssetPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const admin = await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  let d: Awaited<ReturnType<typeof getAssetForAdmin>>;
  try {
    d = await getAssetForAdmin(admin, id);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    return (
      <>
        <TopBar title="ครุภัณฑ์" back="/admin/assets" />
        <StateCard title="ไม่พบครุภัณฑ์" message={e.message} action={{ href: "/admin/assets", label: "กลับไปรายการครุภัณฑ์" }} />
      </>
    );
  }
  const [opts, log] = await Promise.all([
    listAssetFormOptions(admin),
    listAdminLog(admin, { target: { type: "asset", id: d.asset.id }, limit: 50 }),
  ]);
  const { asset, room, custodian } = d;
  const disposed = !!asset.disposedAt;

  return (
    <>
      <TopBar title={asset.name} back="/admin/assets" />
      <div className="content">
        {sp.created ? (
          <div className="alert ok" role="status" style={{ margin: "12px 16px 0" }}>
            <Icon name="check" size={19} color="#2F7A3A" />
            <span>
              <strong>เพิ่มครุภัณฑ์แล้ว</strong>ผู้รับผิดชอบเห็นรายการนี้ในหน้า “ของฉัน” ได้ทันที
            </span>
          </div>
        ) : null}
        {disposed ? (
          <div className="alert err" role="status" style={{ margin: "12px 16px 0" }}>
            <Icon name="warning" size={19} color="#C3002F" />
            <span>
              <strong>จำหน่ายออกแล้ว {fmtDate(asset.disposedAt!)}</strong>
              {d.disposedBy?.fullName ? `โดย${d.disposedBy.fullName} ` : ""}
              {asset.disposedReason ? `เหตุผล: ${asset.disposedReason}` : ""}
            </span>
          </div>
        ) : null}
        <div className="desk-2 pad" style={{ paddingTop: 12 }}>
          <div className="stack" style={{ gap: 12 }}>
            <div className="card" style={{ padding: 16, display: "flex", alignItems: "center", gap: 14 }}>
              <span className="thumb s60">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={typeImg(asset.typeKey)} alt={`ภาพประกอบ${d.typeLabel}`} width={48} height={48} />
              </span>
              <div style={{ display: "flex", flexDirection: "column", gap: 2, lineHeight: 1.4, minWidth: 0 }}>
                <span style={{ fontSize: 18, fontWeight: 700, overflowWrap: "anywhere" }}>{asset.name}</span>
                <span className="mono" style={{ fontSize: 13 }}>{asset.code}</span>
                <span style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                  <span className="tag">{d.typeLabel}</span>
                  {disposed ? <span className="tag off">จำหน่ายแล้ว</span> : <span className="tag ok">ใช้งานอยู่</span>}
                  {d.pending ? <span className="tag info">รอตอบรับ</span> : null}
                </span>
              </div>
            </div>

            <div className="card">
              <Link href={`/admin/rooms/${room.id}`} className="kv" style={{ color: "inherit", textDecoration: "none" }}>
                <span className="k-icon"><Icon name="pin" /></span>
                <span style={{ flex: 1, display: "flex", flexDirection: "column", lineHeight: 1.4, minWidth: 0 }}>
                  <span className="k">{disposed ? "ห้อง ณ วันที่จำหน่าย" : "อยู่ที่"}</span>
                  <span className="v">ห้อง {roomLabel(room)}</span>
                  <span className="k">
                    {d.departmentName}
                    {room.active ? "" : " (ห้องปิดการใช้งาน)"}
                  </span>
                </span>
              </Link>
              <Link href={`/admin/users/${custodian.id}`} className="kv" style={{ color: "inherit", textDecoration: "none" }}>
                <Avatar person={custodian} size={36} />
                <span style={{ flex: 1, display: "flex", flexDirection: "column", lineHeight: 1.4, minWidth: 0 }}>
                  <span className="k">{disposed ? "ผู้ดูแล ณ วันที่จำหน่าย" : "ผู้ดูแล"}</span>
                  <span className="v">{custodian.fullName}</span>
                  <span className="k">
                    {custodian.username}
                    {custodian.active ? "" : " (ปิดการใช้งาน)"}
                  </span>
                </span>
              </Link>
              <Link href={`/assets/${asset.id}`} className="kv" style={{ color: "inherit", textDecoration: "none" }}>
                <span className="k-icon"><Icon name="clock" /></span>
                <span style={{ flex: 1, fontSize: 16, fontWeight: 600 }}>ดูหน้าครุภัณฑ์และประวัติทั้งหมด</span>
                <Icon name="chevronRight" size={18} color="#6B6B75" />
              </Link>
            </div>

            {!disposed ? (
              <AssetActions
                asset={{
                  id: asset.id,
                  code: asset.code,
                  name: asset.name,
                  roomId: room.id,
                  roomCode: room.code,
                  custodianId: custodian.id,
                  custodianName: custodian.fullName,
                }}
                rooms={opts.rooms}
                users={opts.users}
                pending={d.pending ? { toName: d.pending.toUser.fullName } : null}
              />
            ) : null}
          </div>

          <div>
            <h2 className="section-title admin-form-title">ข้อมูลครุภัณฑ์</h2>
            <AssetForm
              assetId={asset.id}
              disabled={disposed}
              types={opts.types}
              initial={{ code: asset.code, name: asset.name, typeKey: asset.typeKey }}
            />
            {disposed ? (
              <p className="note" style={{ margin: "10px 4px 0", fontSize: 14 }}>
                <Icon name="info" size={18} />
                <span>ครุภัณฑ์ที่จำหน่ายแล้วแก้ไขข้อมูลไม่ได้ เก็บไว้เป็นประวัติ</span>
              </p>
            ) : null}
          </div>
        </div>

        <h2 className="section-title strong">บันทึกของครุภัณฑ์นี้</h2>
        <AuditList rows={log} showTarget={false} empty="ยังไม่มีการเปลี่ยนแปลงจากหน้าผู้ดูแลระบบ" />
      </div>
    </>
  );
}
