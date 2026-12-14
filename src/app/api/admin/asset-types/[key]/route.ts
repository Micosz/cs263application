import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { updateAssetType } from "@/services/admin-rooms";

/** แก้ไขชื่อและลำดับของประเภท (รหัสแก้ไม่ได้) (เฉพาะผู้ดูแลระบบ) */
export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    const { key } = await params;
    return updateAssetType(admin, key, await readJson(req));
  });
}
