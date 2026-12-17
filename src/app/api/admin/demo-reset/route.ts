import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { resetDemoByAdmin } from "@/services/demo-data";

/** รีเซ็ตเป็นข้อมูลเดโมตั้งต้น (เฉพาะผู้ดูแลระบบ ต้องส่ง { confirm: "รีเซ็ต" }) */
export async function POST(req: Request) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    return resetDemoByAdmin(admin, await readJson(req));
  });
}
