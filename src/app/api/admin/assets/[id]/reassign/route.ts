import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { adminReassignAsset } from "@/services/admin-assets";

/** ผู้ดูแลระบบเปลี่ยนผู้รับผิดชอบ { toUserId, reason, idempotencyKey } บันทึกลงประวัติครุภัณฑ์ */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    const { id } = await params;
    return adminReassignAsset(admin, id, await readJson(req));
  });
}
