import { and, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, type DbOrTx } from "@/db";
import { adminAuditLog, users, type User } from "@/db/schema";
import { assertAdmin } from "./permissions";

/**
 * ป้ายภาษาไทยของการกระทำในบันทึกแอดมิน
 * หน้าแอดมินส่วนอื่น (ห้อง ครุภัณฑ์ รอบทบทวน) เพิ่มรหัสใหม่ที่นี่ได้เลย เช่น "room.create": "เพิ่มห้อง"
 */
export const ADMIN_ACTION_LABELS = {
  "user.create": "เพิ่มผู้ใช้",
  "user.update": "แก้ไขข้อมูลผู้ใช้",
  "user.role": "เปลี่ยนบทบาท",
  "user.deactivate": "ปิดการใช้งานผู้ใช้",
  "user.reactivate": "เปิดการใช้งานผู้ใช้",
  "user.link_code": "ออกรหัสเชื่อมบัญชี LINE",
  "user.unlink_line": "ยกเลิกการเชื่อม LINE",
  "user.make_admin": "ตั้งเป็นผู้ดูแลระบบด้วยสคริปต์",
  "user.self_signup": "สร้างบัญชีเองจาก LINE",
  "round.create": "เพิ่มรอบทบทวน",
  "round.update": "แก้ไขรอบทบทวน",
  "round.delete": "ลบรอบทบทวน",
  "round.notify_open": "ส่งแจ้งเตือนเปิดรอบทบทวน",
  "round.notify_reminder": "ส่งแจ้งเตือนก่อนปิดรอบทบทวน",
  "room.create": "เพิ่มห้อง",
  "room.update": "แก้ไขข้อมูลห้อง",
  "room.deactivate": "ปิดการใช้งานห้อง",
  "room.reactivate": "เปิดการใช้งานห้อง",
  "asset_type.create": "เพิ่มประเภทครุภัณฑ์",
  "asset_type.update": "แก้ไขประเภทครุภัณฑ์",
  "asset_type.delete": "ลบประเภทครุภัณฑ์",
  "asset.create": "เพิ่มครุภัณฑ์",
  "asset.update": "แก้ไขข้อมูลครุภัณฑ์",
  "asset.move": "ย้ายห้องครุภัณฑ์",
  "asset.reassign": "เปลี่ยนผู้รับผิดชอบครุภัณฑ์",
  "asset.cancel_transfer": "ยกเลิกคำขอส่งต่อของครุภัณฑ์",
  "asset.dispose": "จำหน่ายครุภัณฑ์ออก",
  "asset.import": "นำเข้าครุภัณฑ์จากไฟล์ CSV",
  "demo.reset": "รีเซ็ตข้อมูลเดโม",
} as const satisfies Record<string, string>;

export type AdminAction = keyof typeof ADMIN_ACTION_LABELS;

export const adminActionLabel = (action: string) =>
  (ADMIN_ACTION_LABELS as Record<string, string>)[action] ?? action;

export type AuditTarget = {
  /** ชนิดของสิ่งที่ถูกแก้ เช่น "user", "room", "asset", "review_round" */
  type: string;
  id: string | number;
  /** ชื่อที่อ่านได้ ณ ตอนทำรายการ (ใช้แสดงผลแม้ภายหลังจะถูกแก้ชื่อ) */
  label: string;
};

/**
 * บันทึกว่าผู้ดูแลระบบคนไหนทำอะไร เมื่อไร — เรียกใน transaction เดียวกับการเปลี่ยนแปลง
 * เพื่อให้มีบันทึกก็ต่อเมื่อเปลี่ยนสำเร็จจริง
 * actor = null หมายถึงสคริปต์บนเซิร์ฟเวอร์ (เช่น npm run make-admin / link-code)
 * ห้ามใส่ความลับใน details (เช่น รหัสเชื่อมบัญชี)
 */
export async function logAdminAction(
  tx: DbOrTx,
  actor: Pick<User, "id"> | null,
  action: AdminAction,
  target: AuditTarget,
  details?: Record<string, unknown>,
) {
  await tx.insert(adminAuditLog).values({
    actorId: actor?.id ?? null,
    action,
    targetType: target.type,
    targetId: String(target.id),
    targetLabel: target.label,
    details: details ?? null,
  });
}

/** ป้ายผู้ใช้ที่ใช้ในบันทึก เช่น "คุณอารีย์ สุขใจ (aree.s)" */
export const userLabel = (u: Pick<User, "fullName" | "username">) => `${u.fullName} (${u.username})`;

const actorUser = alias(users, "audit_actor");

/** บันทึกล่าสุด (เฉพาะผู้ดูแลระบบ) กรองตามสิ่งที่ถูกแก้ได้ (ไม่ใส่ id = ทุกรายการของชนิดนั้น) */
export async function listAdminLog(
  admin: User,
  opts: { limit?: number; target?: { type: string; id?: string | number } } = {},
) {
  assertAdmin(admin);
  const where = opts.target
    ? and(
        eq(adminAuditLog.targetType, opts.target.type),
        opts.target.id === undefined ? undefined : eq(adminAuditLog.targetId, String(opts.target.id)),
      )
    : undefined;
  return getDb()
    .select({
      id: adminAuditLog.id,
      action: adminAuditLog.action,
      targetType: adminAuditLog.targetType,
      targetId: adminAuditLog.targetId,
      targetLabel: adminAuditLog.targetLabel,
      details: adminAuditLog.details,
      createdAt: adminAuditLog.createdAt,
      actor: {
        id: actorUser.id,
        fullName: actorUser.fullName,
        username: actorUser.username,
      },
    })
    .from(adminAuditLog)
    .leftJoin(actorUser, eq(actorUser.id, adminAuditLog.actorId))
    .where(where)
    .orderBy(desc(adminAuditLog.createdAt), desc(adminAuditLog.id))
    .limit(opts.limit ?? 50);
}

export type AdminLogRow = Awaited<ReturnType<typeof listAdminLog>>[number];
