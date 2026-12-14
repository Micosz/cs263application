import { handle } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { issueLinkCode } from "@/services/admin";

/** ออกรหัสเชื่อมบัญชี LINE ให้ผู้ใช้ (เฉพาะผู้ดูแลระบบ) — รหัสอยู่ในคำตอบนี้ครั้งเดียว */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const res = await handle(async () => {
    const admin = await requireApiAdmin();
    const { id } = await params;
    return issueLinkCode(admin, id);
  });
  // ห้ามเก็บคำตอบที่มีรหัสไว้ใน cache ใด ๆ
  res.headers.set("Cache-Control", "no-store");
  return res;
}
