import { handle } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { deleteAssetType } from "@/services/admin-rooms";

/** ลบประเภทที่ยังไม่มีครุภัณฑ์ใช้ (เฉพาะผู้ดูแลระบบ) */
export async function POST(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    const { key } = await params;
    return deleteAssetType(admin, key);
  });
}
