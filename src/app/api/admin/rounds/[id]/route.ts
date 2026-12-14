import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { updateRound } from "@/services/rounds";

/** แก้ไขชื่อ/วันเวลาของรอบทบทวน (เฉพาะผู้ดูแลระบบ) */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    const { id } = await params;
    return updateRound(admin, id, await readJson(req));
  });
}
