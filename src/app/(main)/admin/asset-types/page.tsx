import { TopBar } from "@/components/bits";
import { AuditList } from "@/components/AuditList";
import { requireAdmin } from "@/lib/auth";
import { listAssetTypesForAdmin } from "@/services/admin-rooms";
import { listAdminLog } from "@/services/audit";
import { AssetTypeList, NewAssetTypeForm } from "./AssetTypeForms";

export const metadata = { title: "ประเภทครุภัณฑ์" };

/** ประเภทครุภัณฑ์: เพิ่ม แก้ชื่อ/ลำดับ และลบประเภทที่ยังไม่มีครุภัณฑ์ใช้ */
export default async function AdminAssetTypesPage() {
  const admin = await requireAdmin();
  const [types, log] = await Promise.all([
    listAssetTypesForAdmin(admin),
    listAdminLog(admin, { target: { type: "asset_type" }, limit: 20 }),
  ]);

  return (
    <>
      <TopBar title="ประเภทครุภัณฑ์" back="/admin" />
      <div className="content narrow">
        <p className="section-title">{types.length} ประเภท</p>
        <AssetTypeList types={types} />

        <h2 className="section-title strong">เพิ่มประเภท</h2>
        <div className="pad">
          <NewAssetTypeForm nextSort={(types.at(-1)?.sort ?? 0) + 1} />
        </div>

        <h2 className="section-title strong">บันทึกล่าสุด</h2>
        <AuditList rows={log} empty="ยังไม่มีการเปลี่ยนแปลงประเภทครุภัณฑ์" />
      </div>
    </>
  );
}
