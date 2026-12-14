/**
 * แปลงค่าระหว่างช่อง <input type="datetime-local"> กับเวลาจริง (timestamptz) ตามเวลาไทย
 * ช่อง datetime-local ไม่มีเขตเวลา ระบบถือว่าค่าในช่องเป็นเวลา Asia/Bangkok เสมอ
 * (ไม่ขึ้นกับเขตเวลาของเครื่องผู้ใช้หรือ server) ประเทศไทยไม่มีเวลาออมแสงจึงใช้ UTC+7 ตายตัว
 */
const OFFSET_MS = 7 * 60 * 60 * 1000;
const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** Date → "2026-12-01T08:00" (เวลาไทย ละวินาที) สำหรับใส่ค่าเริ่มต้นในช่อง datetime-local */
export function toBangkokInput(d: Date): string {
  return new Date(d.getTime() + OFFSET_MS).toISOString().slice(0, 16);
}

/** "2026-12-01T08:00" (เวลาไทย) → Date หรือ null ถ้ารูปแบบหรือวันที่ไม่ถูกต้อง */
export function fromBangkokInput(value: string): Date | null {
  const m = LOCAL_RE.exec(value.trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const utc = Date.UTC(y, mo - 1, d, h, mi);
  const date = new Date(utc - OFFSET_MS);
  // กันวันที่ที่ไม่มีจริง เช่น 31 ก.พ. (Date.UTC จะเลื่อนไปเดือนถัดไป)
  if (Number.isNaN(date.getTime()) || toBangkokInput(date) !== value.trim()) return null;
  return date;
}
