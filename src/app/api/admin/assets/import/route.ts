import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { importAssets } from "@/services/admin-import";

/** นำเข้าครุภัณฑ์จาก CSV { csv, commit } — commit=false ตรวจอย่างเดียว, true บันทึกทั้งหมดหรือไม่บันทึกเลย */
export async function POST(req: Request) {
  return handle(async () => importAssets(await requireApiAdmin(), await readJson(req)));
}
