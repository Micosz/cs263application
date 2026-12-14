import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { setRoomActive } from "@/services/admin-rooms";

/** ปิด/เปิดการใช้งานห้อง { active: boolean } (เฉพาะผู้ดูแลระบบ) */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    const { id } = await params;
    return setRoomActive(admin, Number(id), await readJson(req));
  });
}
