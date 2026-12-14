import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { adminMoveAsset } from "@/services/admin-assets";

/** ผู้ดูแลระบบย้ายห้อง { toRoomId, reason, idempotencyKey } บันทึกลงประวัติครุภัณฑ์ */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    const { id } = await params;
    return adminMoveAsset(admin, id, await readJson(req));
  });
}
