import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { updateUser } from "@/services/admin";

/** แก้ไขข้อมูลและบทบาทของผู้ใช้ (เฉพาะผู้ดูแลระบบ) */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    const { id } = await params;
    return updateUser(admin, id, await readJson(req));
  });
}
