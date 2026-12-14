import { TopBar } from "@/components/bits";
import { requireAdmin } from "@/lib/auth";
import { listDepartmentsForAdmin } from "@/services/admin";
import { UserForm } from "../UserForm";

export const metadata = { title: "เพิ่มผู้ใช้" };

export default async function NewUserPage() {
  const admin = await requireAdmin();
  const departments = await listDepartmentsForAdmin(admin);
  return (
    <>
      <TopBar title="เพิ่มผู้ใช้" close="/admin/users" />
      <div className="content narrow" style={{ display: "flex", flexDirection: "column", flex: "1 0 auto" }}>
        <UserForm departments={departments.map((d) => ({ id: d.id, name: d.name }))} />
      </div>
    </>
  );
}
