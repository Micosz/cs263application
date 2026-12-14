import { StateCard, TopBar } from "@/components/bits";
import { requireAdmin } from "@/lib/auth";
import { listAssetFormOptions } from "@/services/admin-assets";
import { AssetForm } from "../AssetForm";

export const metadata = { title: "เพิ่มครุภัณฑ์" };

export default async function NewAssetPage() {
  const admin = await requireAdmin();
  const opts = await listAssetFormOptions(admin);
  const ready = opts.types.length && opts.rooms.length && opts.users.length;
  return (
    <>
      <TopBar title="เพิ่มครุภัณฑ์" close="/admin/assets" />
      <div className="content narrow" style={{ display: "flex", flexDirection: "column", flex: "1 0 auto" }}>
        {ready ? (
          <AssetForm types={opts.types} rooms={opts.rooms} users={opts.users} />
        ) : (
          <StateCard
            title="ยังเพิ่มครุภัณฑ์ไม่ได้"
            message="ต้องมีประเภทครุภัณฑ์ ห้องที่ใช้งานอยู่ และผู้ใช้ที่ใช้งานอยู่อย่างน้อยอย่างละหนึ่งรายการก่อน"
            action={{ href: !opts.types.length ? "/admin/asset-types" : !opts.rooms.length ? "/admin/rooms/new" : "/admin/users/new", label: "ไปเพิ่มข้อมูลที่ขาด" }}
          />
        )}
      </div>
    </>
  );
}
