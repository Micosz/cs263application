"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { usePost } from "@/components/client";
import { Icon } from "@/components/Icon";

type Row = {
  line: number;
  code: string;
  name: string;
  type: string;
  typeLabel: string | null;
  room: string;
  departmentName: string | null;
  custodian: string;
  custodianName: string | null;
  errors: string[];
};
type Result = { committed: boolean; rows: Row[]; total: number; errorCount: number; created: number };

const MAX_FILE_BYTES = 1_000_000;

/** วาง/เลือกไฟล์ CSV → ตรวจ → ยืนยัน (server ตรวจซ้ำทั้งไฟล์ตอนบันทึก ถ้ามีแถวผิดจะไม่บันทึกเลย) */
export function ImportFlow() {
  const router = useRouter();
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Result | null>(null);
  const [done, setDone] = useState<Result | null>(null);
  const check = usePost<Result>();
  const commit = usePost<Result>();

  const change = (text: string) => {
    setCsv(text);
    setPreview(null);
    setDone(null);
    commit.setError(null);
  };

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    setFileError(null);
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) {
      setFileError("ไฟล์ใหญ่เกิน 1 MB แบ่งเป็นหลายไฟล์");
      return;
    }
    setFileName(f.name);
    change(await f.text());
  }

  async function runCheck() {
    const r = await check.run("/api/admin/assets/import", { csv, commit: false });
    if (r) setPreview(r);
  }

  async function runCommit() {
    const r = await commit.run("/api/admin/assets/import", { csv, commit: true });
    if (!r) return;
    if (r.committed) {
      setDone(r);
      setPreview(null);
      router.refresh();
    } else {
      // ข้อมูลในระบบเปลี่ยนระหว่างนั้น: แสดงผลตรวจล่าสุด
      setPreview(r);
    }
  }

  if (done) {
    return (
      <div className="done">
        <h2>
          <Icon name="check" size={26} color="var(--green)" stroke={2.6} />
          นำเข้าแล้ว {done.created} รายการ
        </h2>
        <p>ทุกชิ้นมีประวัติ “เพิ่มเข้าระบบ” และผู้รับผิดชอบเห็นในหน้า “ของฉัน” ได้ทันที</p>
        <div style={{ display: "flex", gap: 10 }}>
          <Link href="/admin/assets" className="btn sm">
            ไปรายการครุภัณฑ์
          </Link>
          <button
            type="button"
            className="btn secondary sm"
            onClick={() => {
              setDone(null);
              setCsv("");
              setFileName(null);
            }}
          >
            นำเข้าไฟล์อื่น
          </button>
        </div>
      </div>
    );
  }

  const ok = preview && !preview.errorCount;
  return (
    <>
      <div className="pad stack" style={{ marginTop: 16, gap: 12 }}>
        <label className="btn secondary sm" style={{ flex: "none", cursor: "pointer" }}>
          <Icon name="upload" size={18} /> เลือกไฟล์ CSV
          <input type="file" accept=".csv,text/csv,text/plain" onChange={onFile} className="sr-only" />
        </label>
        {fileName ? <p className="meta" style={{ margin: 0 }}>ไฟล์: {fileName}</p> : null}
        {fileError ? <p className="field-error" role="alert">{fileError}</p> : null}
        <label className="field">
          <span>หรือวางข้อความ CSV</span>
          <textarea
            className="textarea mono-input"
            style={{ minHeight: 160 }}
            value={csv}
            onChange={(e) => {
              setFileName(null);
              change(e.target.value);
            }}
            placeholder={"code,name,type,room,department,custodian\n7440-001-0200/69,โน้ตบุ๊ก Dell Latitude 5450,laptop,304,,aree.s"}
            spellCheck={false}
          />
        </label>
        {check.error ? <p className="field-error" role="alert">{check.error.error}</p> : null}
        <button type="button" className="btn" style={{ flex: "none" }} disabled={!csv.trim() || check.pending} onClick={runCheck}>
          {check.pending ? "กำลังตรวจ…" : "ตรวจข้อมูล"}
        </button>
      </div>

      {preview ? (
        <section aria-live="polite">
          <h2 className="section-title strong">
            {ok ? `พร้อมนำเข้า ${preview.total} รายการ` : `พบปัญหา ${preview.errorCount} จาก ${preview.total} แถว`}
          </h2>
          {!ok ? (
            <div className="alert warn" role="note" style={{ margin: "0 var(--gutter) 14px" }}>
              <Icon name="warning" size={19} color="var(--orange)" />
              <span>
                <strong>ยังนำเข้าไม่ได้</strong>แก้ไขแถวที่มีปัญหาในไฟล์แล้วตรวจใหม่ ระบบจะนำเข้าเมื่อทุกแถวถูกต้องเท่านั้น
              </span>
            </div>
          ) : null}
          <div className="list">
            {preview.rows.map((r) => (
              <div key={r.line} className={`item import-row${r.errors.length ? " has-error" : ""}`}>
                <span className="import-line" aria-label={`บรรทัด ${r.line}`}>{r.line}</span>
                <span className="item-body">
                  <span className="item-title" style={{ fontSize: 15 }}>{r.name || "(ไม่มีชื่อ)"}</span>
                  <span className="mono">{r.code || "(ไม่มีเลข)"}</span>
                  <span className="meta">
                    {[
                      r.typeLabel ?? r.type,
                      r.room ? `ห้อง ${r.room}${r.departmentName ? ` ${r.departmentName}` : ""}` : null,
                      r.custodianName ?? r.custodian,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                  {r.errors.map((e) => (
                    <span key={e} className="import-error">
                      {e}
                    </span>
                  ))}
                </span>
                {r.errors.length ? null : <Icon name="check" size={18} color="var(--green)" stroke={2.4} />}
              </div>
            ))}
          </div>
          {commit.error ? (
            <p className="field-error" role="alert" style={{ margin: "12px var(--gutter) 0" }}>{commit.error.error}</p>
          ) : null}
          {ok ? (
            <div className="actionbar">
              <button type="button" className="btn" disabled={commit.pending} onClick={runCommit}>
                {commit.pending ? "กำลังนำเข้า…" : `นำเข้า ${preview.total} รายการ`}
              </button>
            </div>
          ) : (
            <div className="page-end" />
          )}
        </section>
      ) : null}
    </>
  );
}
