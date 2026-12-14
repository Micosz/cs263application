import { handle } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { adminCancelTransfer } from "@/services/admin-assets";

/** ผู้ดูแลระบบยกเลิกคำขอส่งต่อที่รอตอบของครุภัณฑ์ชิ้นนี้ */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    const { id } = await params;
    return adminCancelTransfer(admin, id);
  });
}
