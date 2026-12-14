import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { createAsset } from "@/services/admin-assets";

/** เพิ่มครุภัณฑ์ (เฉพาะผู้ดูแลระบบ) */
export async function POST(req: Request) {
  return handle(async () => createAsset(await requireApiAdmin(), await readJson(req)));
}
