import { safeNext } from "./safe-next";

/**
 * หน้าเว็บที่ควรเปิดเมื่อเข้าทาง LIFF
 *
 * LINE เปิด https://liff.line.me/{LIFF_ID}/requests (ลิงก์ในข้อความหรือ Rich menu) แบบนี้:
 * 1. เปิด endpoint ก่อน: /liff?liff.state=%2Frequests
 * 2. liff.init() พาต่อไป endpoint + path: /liff/requests
 * หน้า /liff/[[...path]] จึงแปลง path ที่ต่อท้าย /liff กลับเป็นหน้าเว็บ (/requests)
 * พร้อมตัด query ที่ LIFF/LINE Login เติมมาเอง (liff.*, liffClientId, liffRedirectUri, code, state)
 */
export function liffTargetFromPath(
  path: string[] | undefined,
  searchParams: Record<string, string | string[] | undefined>,
): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams)) {
    if (k.startsWith("liff") || k === "code" || k === "state" || typeof v !== "string") continue;
    qs.set(k, v);
  }
  const raw = `/${(path ?? []).map(encodeURIComponent).join("/")}${qs.size ? `?${qs}` : ""}`;
  return safeNext(raw);
}

/**
 * ขั้น 1 ข้างบน (ยังอยู่ที่ /liff?liff.state=...) ใช้ path ใน liff.state ถ้าเป็น path ภายในเว็บที่ปลอดภัย
 * ไม่งั้นใช้ target ที่คำนวณจาก path ของหน้า
 */
export function liffDestination(search: string, target: string): string {
  const state = new URLSearchParams(search).get("liff.state");
  return state ? safeNext(state, target) : target;
}
