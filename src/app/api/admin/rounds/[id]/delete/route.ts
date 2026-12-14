import { handle } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { deleteRound } from "@/services/rounds";

/** ลบรอบที่ยังไม่เริ่มและยังไม่มีผลทบทวน/แจ้งเตือน (เฉพาะผู้ดูแลระบบ) */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    const { id } = await params;
    return deleteRound(admin, id);
  });
}
