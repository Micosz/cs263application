import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { disposeAsset } from "@/services/admin-assets";

/** จำหน่ายครุภัณฑ์ออก { reason } (ไม่ลบ ประวัติยังอยู่) */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    const { id } = await params;
    return disposeAsset(admin, id, await readJson(req));
  });
}
