import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { createUser } from "@/services/admin";

/** เพิ่มผู้ใช้ (เฉพาะผู้ดูแลระบบ) */
export async function POST(req: Request) {
  return handle(async () => createUser(await requireApiAdmin(), await readJson(req)));
}
