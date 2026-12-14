import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { updateAsset } from "@/services/admin-assets";

/** แก้ไขเลขครุภัณฑ์ ชื่อ ประเภท (เฉพาะผู้ดูแลระบบ) */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    const { id } = await params;
    return updateAsset(admin, id, await readJson(req));
  });
}
