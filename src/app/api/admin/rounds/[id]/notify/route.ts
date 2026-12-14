import { handle, readJson } from "@/lib/api";
import { requireApiAdmin } from "@/lib/auth";
import { notifyRoundByAdmin } from "@/services/round-notify";

// ส่ง LINE ทีละไม่กี่คนพร้อมกัน ผู้รับจำนวนมากอาจใช้เวลาหลายวินาที
export const maxDuration = 60;

/** ส่งแจ้งเตือนเปิดรอบ ({ kind: "opened" }) หรือเตือนคนที่ยังไม่ครบ ({ kind: "reminder" }) — กดซ้ำไม่ส่งซ้ำคน */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireApiAdmin();
    const { id } = await params;
    return notifyRoundByAdmin(admin, id, await readJson(req), new URL(req.url).origin);
  });
}
