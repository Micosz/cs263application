import { handle } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { unlinkUserLine } from "@/services/admin";

/** ยกเลิกการเชื่อม LINE ของผู้ใช้คนอื่น และออกจากระบบทุกอุปกรณ์ของผู้ใช้นั้น (เฉพาะผู้ดูแลระบบ) */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    const { id } = await params;
    return unlinkUserLine(admin, id);
  });
}
