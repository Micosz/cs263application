import { handle } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { importTemplateCsv } from "@/services/admin-import";

/** ดาวน์โหลดแม่แบบ CSV สำหรับนำเข้าครุภัณฑ์ (เฉพาะผู้ดูแลระบบ) */
export async function GET() {
  try {
    await requireApiAdmin();
  } catch (e) {
    return handle(() => Promise.reject(e));
  }
  return new Response(importTemplateCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="asset-import-template.csv"',
      "Cache-Control": "no-store",
    },
  });
}
