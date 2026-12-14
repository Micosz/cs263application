import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { createRoom } from "@/services/admin-rooms";

/** เพิ่มห้อง (เฉพาะผู้ดูแลระบบ) */
export async function POST(req: Request) {
  return handle(async () => createRoom(await requireApiAdmin(), await readJson(req)));
}
