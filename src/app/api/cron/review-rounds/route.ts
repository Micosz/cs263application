import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { runReviewRoundJob } from "@/services/round-notify";

// ส่ง LINE ทีละไม่กี่คนพร้อมกัน ผู้รับจำนวนมากอาจใช้เวลาหลายวินาที
export const maxDuration = 60;

const digest = (s: string) => createHash("sha256").update(s).digest();

/** เทียบ Authorization: Bearer <CRON_SECRET> แบบเวลาคงที่ */
function authorized(header: string | null, secret: string) {
  if (!header) return false;
  return timingSafeEqual(digest(header), digest(`Bearer ${secret}`));
}

/**
 * งานรายวันของรอบทบทวน (ตั้งเวลาใน vercel.json) — แจ้งเปิดรอบที่ยังไม่ได้แจ้ง และเตือนก่อนปิดรอบ
 * Vercel Cron ส่ง Authorization: Bearer <CRON_SECRET> มาเอง
 * ไม่ได้ตั้ง CRON_SECRET = ปิดงานนี้ (503), secret ไม่ตรง = 401
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { error: "ยังไม่ได้ตั้งค่า CRON_SECRET งานอัตโนมัตินี้จึงปิดอยู่", code: "cron_disabled" },
      { status: 503 },
    );
  }
  if (!authorized(req.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "ไม่มีสิทธิ์เรียกงานนี้", code: "unauthenticated" }, { status: 401 });
  }
  return handle(() => runReviewRoundJob(new Date(), new URL(req.url).origin));
}
