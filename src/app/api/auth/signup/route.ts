import { handle } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { clearPendingLine, getPendingLine, startSession } from "@/lib/session";
import { signUpWithLine } from "@/services/self-signup";

/** LINE ที่ยืนยันแล้วแต่ยังไม่มีบัญชี: สร้างบัญชีใหม่ (ชื่อผู้ใช้ว่างตัวถัดไป) แล้วเข้าสู่ระบบทันที */
export async function POST() {
  return handle(async () => {
    const pending = await getPendingLine();
    if (!pending) {
      throw new AppError(401, "expired", "หมดเวลาเชื่อมบัญชี กรุณาเข้าสู่ระบบด้วย LINE อีกครั้ง");
    }
    const u = await signUpWithLine(pending);
    await clearPendingLine();
    await startSession(u.id, pending.via);
    return { ok: true, fullName: u.fullName, username: u.username, lineName: pending.name };
  });
}
