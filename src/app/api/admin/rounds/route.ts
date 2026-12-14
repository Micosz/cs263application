import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { createRound } from "@/services/rounds";

/** เพิ่มรอบทบทวน (เฉพาะผู้ดูแลระบบ) — ช่วงเวลาซ้อนกับรอบอื่นได้ 409 */
export async function POST(req: Request) {
  return handle(async () => createRound(await requireApiAdmin(), await readJson(req)));
}
