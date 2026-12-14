import type { User } from "@/db/schema";
import { Errors } from "@/lib/errors";

/**
 * นโยบายสิทธิ์ (ตรวจที่ server ทุกครั้ง)
 * - ดูครุภัณฑ์: ผู้ดูแลระบบเห็นทั้งหมด, บุคลากรเห็นครุภัณฑ์ในห้องของสาขาตัวเอง และชิ้นที่ตนรับผิดชอบ
 * - เริ่มย้ายห้อง/ส่งต่อ: เฉพาะผู้รับผิดชอบปัจจุบันของชิ้นนั้น
 * - ตอบคำขอ: เฉพาะผู้รับที่ระบุในคำขอ
 * - ดูคำขอ: ผู้ส่ง ผู้รับ หรือผู้ดูแลระบบ
 * - หน้าแอดมิน (/admin, /api/admin/*): เฉพาะ role=admin ที่ยังใช้งานอยู่ ตรวจทั้งที่หน้า/API และใน service
 */
export function canViewAsset(
  user: Pick<User, "id" | "role" | "departmentId">,
  asset: { custodianId: string; roomDepartmentId: number },
) {
  return (
    user.role === "admin" ||
    asset.custodianId === user.id ||
    asset.roomDepartmentId === user.departmentId
  );
}

export function canViewRequest(
  user: Pick<User, "id" | "role">,
  req: { fromUserId: string; toUserId: string },
) {
  return user.role === "admin" || req.fromUserId === user.id || req.toUserId === user.id;
}

export function isAdmin(user: Pick<User, "role" | "active"> | null | undefined) {
  return !!user && user.role === "admin" && user.active;
}

/** ใช้ต้นทุก service ของหน้าแอดมิน (ตรวจซ้ำแม้หน้า/API ตรวจแล้ว) */
export function assertAdmin(user: Pick<User, "role" | "active"> | null | undefined): asserts user {
  if (!isAdmin(user)) throw Errors.forbidden("เฉพาะผู้ดูแลระบบเท่านั้น");
}
