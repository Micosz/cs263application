import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { createAssetType } from "@/services/admin-rooms";

/** เพิ่มประเภทครุภัณฑ์ (เฉพาะผู้ดูแลระบบ) */
export async function POST(req: Request) {
  return handle(async () => createAssetType(await requireApiAdmin(), await readJson(req)));
}
