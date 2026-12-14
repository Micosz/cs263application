import { TopBar } from "@/components/bits";
import { requireAdmin } from "@/lib/auth";
import { listAssetTypesForAdmin } from "@/services/admin-rooms";
import { IMPORT_COLUMN_LABELS, IMPORT_COLUMNS, MAX_IMPORT_ROWS } from "@/services/admin-import";
import { ImportFlow } from "./ImportFlow";

export const metadata = { title: "นำเข้าครุภัณฑ์จาก CSV" };

/** นำเข้ารายการครุภัณฑ์จาก CSV: วาง/เลือกไฟล์ → ตรวจ (แสดงข้อผิดพลาดรายแถว) → ยืนยันบันทึกทั้งหมดในครั้งเดียว */
export default async function ImportAssetsPage() {
  const admin = await requireAdmin();
  const types = await listAssetTypesForAdmin(admin);
  return (
    <>
      <TopBar title="นำเข้าครุภัณฑ์จาก CSV" back="/admin/assets" />
      <div className="content narrow">
        <div className="pad" style={{ paddingTop: 14 }}>
          <div className="card pad16">
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>รูปแบบไฟล์</h2>
            <p className="meta" style={{ marginTop: 4, lineHeight: 1.55 }}>
              แถวแรกเป็นหัวตาราง <span className="mono" style={{ color: "var(--ink)" }}>{IMPORT_COLUMNS.join(",")}</span>{" "}
              แล้วหนึ่งแถวต่อครุภัณฑ์หนึ่งชิ้น ไม่เกิน {MAX_IMPORT_ROWS.toLocaleString("th-TH")} แถวต่อครั้ง
            </p>
            <ul className="bullets" style={{ marginTop: 10 }}>
              {IMPORT_COLUMNS.map((c) => (
                <li key={c}>
                  <span className="mono" style={{ minWidth: 86, color: "var(--ink)", fontSize: 13 }}>{c}</span>
                  <span>
                    {IMPORT_COLUMN_LABELS[c]}
                    {c === "type" ? ` เช่น ${types.slice(0, 3).map((t) => t.key).join(", ")}` : ""}
                    {c === "department" ? " (เว้นว่างได้ถ้าเลขห้องไม่ซ้ำกับสาขาอื่น)" : ""}
                    {c === "custodian" ? " เช่น aree.s" : ""}
                  </span>
                </li>
              ))}
            </ul>
            <a href="/api/admin/assets/import/template" className="btn secondary sm block" style={{ marginTop: 14 }} download>
              ดาวน์โหลดแม่แบบ CSV
            </a>
          </div>
        </div>
        <ImportFlow />
      </div>
    </>
  );
}
