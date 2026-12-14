/**
 * อ่าน/เขียน CSV ตาม RFC 4180 (คั่นด้วย , ใส่ "..." ได้ "" = เครื่องหมายคำพูด ขึ้นบรรทัดใหม่ในช่องที่ครอบด้วย "" ได้)
 * รองรับ BOM และ CRLF จาก Excel; ข้ามบรรทัดว่าง และคืนเลขบรรทัดจริงในไฟล์ไว้แสดงข้อผิดพลาด
 */
export function parseCsv(text: string): { line: number; cells: string[] }[] {
  const s = text.replace(/^\uFEFF/, "");
  const out: { line: number; cells: string[] }[] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let rowLine = 1;
  const endRow = () => {
    row.push(cell);
    if (row.some((c) => c.trim() !== "")) out.push({ line: rowLine, cells: row });
    row = [];
    cell = "";
  };
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        if (ch === "\n") line++;
        cell += ch;
      }
    } else if (ch === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      endRow();
      line++;
      rowLine = line;
    } else {
      cell += ch;
    }
  }
  endRow();
  return out;
}

/** แปลงหนึ่งแถวเป็นบรรทัด CSV (ครอบ "" เมื่อมี , " หรือขึ้นบรรทัดใหม่) */
export function toCsvRow(cells: string[]) {
  return cells.map((c) => (/[",\r\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",");
}
