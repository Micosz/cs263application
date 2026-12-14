import { TopBar } from "@/components/bits";
import { requireAdmin } from "@/lib/auth";
import { listDepartmentsForAdmin } from "@/services/admin";
import { RoomForm } from "../RoomForm";

export const metadata = { title: "เพิ่มห้อง" };

export default async function NewRoomPage() {
  const admin = await requireAdmin();
  const departments = await listDepartmentsForAdmin(admin);
  return (
    <>
      <TopBar title="เพิ่มห้อง" close="/admin/rooms" />
      <div className="content narrow fill">
        <RoomForm departments={departments.map((d) => ({ id: d.id, name: d.name }))} />
      </div>
    </>
  );
}
