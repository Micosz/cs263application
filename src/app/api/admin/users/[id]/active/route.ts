import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { setUserActive } from "@/services/admin";

/** ปิด/เปิดการใช้งานผู้ใช้ { active: boolean } (เฉพาะผู้ดูแลระบบ) */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    const { id } = await params;
    return setUserActive(admin, id, await readJson(req));
  });
}
