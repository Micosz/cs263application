import Link from "next/link";
import { Suspense } from "react";
import { Avatar, Thumb, TopBar } from "@/components/bits";
import { Icon } from "@/components/Icon";
import { requireAdmin } from "@/lib/auth";
import { fmtDate, fmtNumber, shortName } from "@/lib/format";
import { ADMIN_ASSET_STATUS, listAssetsForAdmin, type AdminAssetStatus } from "@/services/admin-assets";
import { listAssetTypesForAdmin, listRoomsForAdmin } from "@/services/admin-rooms";
import { SelectFilter } from "./SelectFilter";

export const metadata = { title: "ครุภัณฑ์" };

type SP = { q?: string; status?: string; type?: string; room?: string; limit?: string };

/** ครุภัณฑ์ทุกสาขาสำหรับผู้ดูแลระบบ: ค้นหา กรองประเภท/ห้อง/สถานะจำหน่าย แล้วเปิดเพื่อแก้ไข */
export default async function AdminAssetsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const status: AdminAssetStatus = sp.status && sp.status in ADMIN_ASSET_STATUS ? (sp.status as AdminAssetStatus) : "active";
  const limit = Math.min(Number(sp.limit) || 100, 1000);
  const [data, types, rooms] = await Promise.all([
    listAssetsForAdmin(admin, {
      q: sp.q?.slice(0, 100),
      status,
      type: sp.type || undefined,
      roomId: sp.room ? Number(sp.room) || undefined : undefined,
      limit,
    }),
    listAssetTypesForAdmin(admin),
    listRoomsForAdmin(admin),
  ]);

  const href = (patch: Partial<SP>) => {
    const p = new URLSearchParams();
    const merged = { ...sp, limit: undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, String(v));
    const s = p.toString();
    return s ? `/admin/assets?${s}` : "/admin/assets";
  };

  return (
    <>
      <TopBar
        title="ครุภัณฑ์"
        back="/admin"
        right={
          <Link href="/admin/assets/new" className="btn-outline-red">
            เพิ่มครุภัณฑ์
          </Link>
        }
      />
      <div className="content">
        <form action="/admin/assets" role="search" className="search" style={{ margin: "12px 16px 0" }}>
          <Icon name="search" size={19} color="#17171A" />
          <input
            name="q"
            defaultValue={sp.q ?? ""}
            placeholder="เลขครุภัณฑ์ ชื่อ ห้อง หรือผู้ดูแล"
            aria-label="ค้นหาด้วยเลขครุภัณฑ์ ชื่อ ห้อง หรือผู้ดูแล"
            enterKeyHint="search"
          />
          {status !== "active" ? <input type="hidden" name="status" value={status} /> : null}
          {sp.type ? <input type="hidden" name="type" value={sp.type} /> : null}
          {sp.room ? <input type="hidden" name="room" value={sp.room} /> : null}
        </form>

        <div className="chips" role="group" aria-label="สถานะ">
          {(Object.entries(ADMIN_ASSET_STATUS) as [AdminAssetStatus, string][]).map(([id, label]) => (
            <Link
              key={id}
              href={href({ status: id === "active" ? undefined : id })}
              className="chip"
              aria-pressed={status === id}
              replace
              scroll={false}
            >
              {label}
            </Link>
          ))}
        </div>

        <div className="filter-row">
          <Suspense>
            <SelectFilter
              name="type"
              label="ประเภท"
              allLabel="ทุกประเภท"
              options={types.map((t) => ({ value: t.key, label: t.label }))}
            />
            <SelectFilter
              name="room"
              label="ห้อง"
              allLabel="ทุกห้อง"
              options={rooms.map((r) => ({
                value: String(r.id),
                label: `ห้อง ${r.code}${r.active ? "" : " (ปิดการใช้งาน)"}`,
              }))}
            />
          </Suspense>
          <Link href="/admin/assets/import" className="pill">
            <Icon name="upload" size={16} stroke={2.2} /> นำเข้า CSV
          </Link>
        </div>

        <p className="section-title">
          {fmtNumber(data.total)} รายการ{status === "disposed" ? "ที่จำหน่ายแล้ว" : status === "all" ? " (รวมที่จำหน่ายแล้ว)" : ""}
        </p>
        <div className="list">
          <div className="table-head admin-asset-cols" aria-hidden="true">
            <span />
            <span>ครุภัณฑ์</span>
            <span>ห้อง</span>
            <span>ผู้ดูแล</span>
            <span>สถานะ</span>
          </div>
          {data.rows.map((r) => (
            <Link key={r.id} href={`/admin/assets/${r.id}`} className="item admin-asset-row" title={r.name}>
              <Thumb type={r.type} />
              <span className="item-body admin-asset-main">
                <span style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
                  <span className="item-title">{r.name}</span>
                  <span className="mono">{r.code}</span>
                </span>
                <span className="meta admin-asset-meta">
                  <span className="cell-room">
                    ห้อง {r.roomCode}
                    <span className="cell-dept">{r.departmentName}</span>
                  </span>
                  <span className="cell-who">
                    <Avatar person={r.custodian} size={26} />
                    <span>
                      <span className="mobile-only">ดูแลโดย</span>
                      {shortName(r.custodian.fullName)}
                    </span>
                  </span>
                </span>
              </span>
              <span className="admin-asset-status">
                {r.disposedAt ? (
                  <span className="tag off">จำหน่าย {fmtDate(r.disposedAt)}</span>
                ) : r.pending ? (
                  <span className="tag info">รอตอบรับ</span>
                ) : (
                  <span className="tag ok desk-only">ใช้งานอยู่</span>
                )}
              </span>
            </Link>
          ))}
          {!data.rows.length ? (
            <p className="empty" role="status">
              {sp.q ? `ไม่พบ “${sp.q}”` : "ไม่มีครุภัณฑ์ในกลุ่มนี้"}
            </p>
          ) : null}
        </div>
        {data.hasMore ? (
          <div style={{ padding: "12px 16px" }}>
            <Link href={href({ limit: String(limit + 100) })} className="btn secondary sm block" scroll={false}>
              แสดงเพิ่ม
            </Link>
          </div>
        ) : (
          <div style={{ height: 24 }} />
        )}
      </div>
    </>
  );
}
