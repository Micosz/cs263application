import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { updateRoom } from "@/services/admin-rooms";

/** แก้ไขเลขห้อง ชื่อ สาขา (เฉพาะผู้ดูแลระบบ) */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    const { id } = await params;
    return updateRoom(admin, Number(id), await readJson(req));
  });
}
