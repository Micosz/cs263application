import { and, asc, eq, isNull, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DbOrTx } from "@/db";
import { departments, sessions, users, type User } from "@/db/schema";
import { Errors, isUniqueViolation } from "@/lib/errors";
import { writeLinkCode } from "./account";
import { logAdminAction, userLabel } from "./audit";
import { assertAdmin } from "./permissions";

/*
 * หน้าแอดมิน: จัดการผู้ใช้และรหัสเชื่อม LINE
 * ทุกฟังก์ชันรับผู้ดูแลระบบที่ล็อกอินอยู่เป็นตัวแรกและตรวจสิทธิ์เองเสมอ (แม้หน้า/API ตรวจแล้ว)
 * การเปลี่ยนแปลงทุกครั้งบันทึกลง admin_audit_log ใน transaction เดียวกัน
 */

export const ROLES = ["staff", "admin"] as const;
export const ROLE_LABELS: Record<(typeof ROLES)[number], string> = {
  staff: "บุคลากร",
  admin: "ผู้ดูแลระบบ",
};

const MAX_LINK_ATTEMPTS = 5;

/** ชื่อผู้ใช้ TU: ตัวพิมพ์เล็ก a-z 0-9 จุด ขีด ขีดล่าง เช่น aree.s */
export const usernameSchema = z
  .string({ error: "กรอกชื่อผู้ใช้ TU" })
  .trim()
  .toLowerCase()
  .min(1, "กรอกชื่อผู้ใช้ TU")
  .max(64, "ชื่อผู้ใช้ TU ยาวได้ไม่เกิน 64 ตัวอักษร")
  .regex(/^[a-z0-9][a-z0-9._-]*$/, "ชื่อผู้ใช้ TU ใช้ได้เฉพาะ a-z, 0-9, จุด, ขีด และขีดล่าง เช่น aree.s");

export const userInput = z.object({
  username: usernameSchema,
  fullName: z
    .string({ error: "กรอกชื่อ-นามสกุล" })
    .trim()
    .min(1, "กรอกชื่อ-นามสกุล")
    .max(120, "ชื่อ-นามสกุลยาวได้ไม่เกิน 120 ตัวอักษร"),
  position: z.string().trim().max(120, "ตำแหน่งยาวได้ไม่เกิน 120 ตัวอักษร").default(""),
  departmentId: z.number({ error: "เลือกสาขา" }).int().positive("เลือกสาขา"),
  role: z.enum(ROLES, { error: "เลือกบทบาท" }),
});
export type UserInput = z.infer<typeof userInput>;

export const activeInput = z.object({
  active: z.boolean({ error: "ไม่ระบุสถานะการใช้งาน" }),
});

// สีรูปประจำตัวชุดเดียวกับข้อมูลตัวอย่าง เลือกตามชื่อผู้ใช้ให้คงที่
const AVATARS: [string, string][] = [
  ["#DCE6F0", "#24506E"],
  ["#E7DFF0", "#563A72"],
  ["#F2E3D6", "#7A4318"],
  ["#DDEBDD", "#2F5E33"],
  ["#F0DDE2", "#85243C"],
  ["#DCECEE", "#245F66"],
  ["#E3E3EA", "#3A3A48"],
];
export function avatarFor(username: string) {
  let h = 0;
  for (const ch of username) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATARS[h % AVATARS.length];
}

const usernameTaken = () =>
  Errors.conflict("username_taken", "มีชื่อผู้ใช้ TU นี้ในระบบแล้ว ตรวจสอบรายชื่อผู้ใช้หรือใช้ชื่ออื่น");
const lastAdmin = () =>
  Errors.conflict(
    "last_admin",
    "ต้องมีผู้ดูแลระบบที่ใช้งานอยู่อย่างน้อย 1 คน ตั้งผู้ใช้อื่นเป็นผู้ดูแลระบบก่อน",
  );
const userNotFound = () => Errors.notFound("ไม่พบผู้ใช้นี้");

/* ---------------------------- อ่าน ---------------------------- */

export const ADMIN_USER_FILTERS = {
  active: "ใช้งานอยู่",
  noline: "ยังไม่เชื่อม LINE",
  admin: "ผู้ดูแลระบบ",
  inactive: "ปิดการใช้งาน",
} as const;
export type AdminUserFilter = keyof typeof ADMIN_USER_FILTERS;

function userFilter(f: AdminUserFilter | undefined): SQL | undefined {
  switch (f) {
    case "active":
      return eq(users.active, true);
    case "noline":
      return and(eq(users.active, true), isNull(users.lineUserId));
    case "admin":
      return eq(users.role, "admin");
    case "inactive":
      return eq(users.active, false);
    default:
      return undefined;
  }
}

function adminUserSelect() {
  return getDb()
    .select({
      id: users.id,
      username: users.username,
      fullName: users.fullName,
      position: users.position,
      departmentId: users.departmentId,
      departmentName: departments.name,
      role: users.role,
      active: users.active,
      avatarBg: users.avatarBg,
      avatarFg: users.avatarFg,
      lineDisplayName: users.lineDisplayName,
      lineLinkedAt: users.lineLinkedAt,
      hasLine: sql<boolean>`${users.lineUserId} is not null`,
      /** มีรหัสเชื่อมบัญชีที่ยังใช้ได้ค้างอยู่ (ไม่คืน hash) */
      codePending: sql<boolean>`coalesce(${users.linkCodeHash} is not null and ${users.linkCodeExpiresAt} > now() and ${users.linkFailedAttempts} < ${MAX_LINK_ATTEMPTS}, false)`,
      linkCodeExpiresAt: users.linkCodeExpiresAt,
      assetCount: sql<number>`(select count(*)::int from assets where assets.custodian_id = ${users.id} and assets.disposed_at is null)`,
      createdAt: users.createdAt,
    })
    .from(users)
    .innerJoin(departments, eq(departments.id, users.departmentId))
    .$dynamic();
}

/** รายชื่อผู้ใช้ทั้งหมดสำหรับหน้าแอดมิน */
export async function listUsersForAdmin(admin: User, filter?: AdminUserFilter) {
  assertAdmin(admin);
  return adminUserSelect()
    .where(userFilter(filter))
    .orderBy(sql`${users.active} desc`, asc(users.fullName), asc(users.username));
}

export type AdminUserRow = Awaited<ReturnType<typeof listUsersForAdmin>>[number];

export async function getUserForAdmin(admin: User, userId: string) {
  assertAdmin(admin);
  if (!z.uuid().safeParse(userId).success) throw userNotFound();
  const [u] = await adminUserSelect().where(eq(users.id, userId));
  if (!u) throw userNotFound();
  return u;
}

export async function listDepartmentsForAdmin(admin: User) {
  assertAdmin(admin);
  return getDb().select().from(departments).orderBy(asc(departments.id));
}

export async function countUsersForAdmin(admin: User) {
  assertAdmin(admin);
  const [r] = await getDb()
    .select({
      total: sql<number>`count(*)::int`,
      active: sql<number>`count(*) filter (where ${users.active})::int`,
      noLine: sql<number>`count(*) filter (where ${users.active} and ${users.lineUserId} is null)::int`,
      admins: sql<number>`count(*) filter (where ${users.active} and ${users.role} = 'admin')::int`,
    })
    .from(users);
  return r;
}

/* ---------------------------- เขียน ---------------------------- */

/**
 * ล็อกแถวผู้ดูแลระบบที่ใช้งานอยู่ทั้งหมด (เรียงตาม id เพื่อกัน deadlock) แล้วจึงล็อกผู้ใช้เป้าหมาย
 * คำขอที่ทำพร้อมกันจึงต้องรอกันและเห็นจำนวนผู้ดูแลระบบล่าสุดเสมอ (กันลดสิทธิ์แอดมินคนสุดท้ายซ้อนกัน)
 */
async function lockForAdminChange(tx: DbOrTx, admin: User, userId: string) {
  if (!z.uuid().safeParse(userId).success) throw userNotFound();
  const admins = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, "admin"), eq(users.active, true)))
    .orderBy(asc(users.id))
    .for("update");
  const adminIds = admins.map((a) => a.id);
  // ผู้ทำรายการอาจถูกลดสิทธิ์ไประหว่างนั้น ตรวจซ้ำหลังล็อก
  if (!adminIds.includes(admin.id)) throw Errors.forbidden("เฉพาะผู้ดูแลระบบเท่านั้น");
  const [target] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
  if (!target) throw userNotFound();
  const isLastActiveAdmin = adminIds.length <= 1 && adminIds[0] === target.id;
  return { target, isLastActiveAdmin };
}

async function assertDepartment(tx: DbOrTx, departmentId: number) {
  const [d] = await tx.select().from(departments).where(eq(departments.id, departmentId));
  if (!d) throw Errors.invalid("ไม่พบสาขานี้ เลือกสาขาใหม่");
  return d;
}

/** เพิ่มผู้ใช้ (ยังไม่เชื่อม LINE — ออกรหัสเชื่อมบัญชีให้ภายหลัง) */
export async function createUser(admin: User, raw: unknown) {
  assertAdmin(admin);
  const input = userInput.parse(raw);
  try {
    return await getDb().transaction(async (tx) => {
      await assertDepartment(tx, input.departmentId);
      const [bg, fg] = avatarFor(input.username);
      const [u] = await tx
        .insert(users)
        .values({ ...input, avatarBg: bg, avatarFg: fg })
        .returning();
      await logAdminAction(tx, admin, "user.create", { type: "user", id: u.id, label: userLabel(u) }, {
        role: u.role,
        departmentId: u.departmentId,
      });
      return { id: u.id, username: u.username, fullName: u.fullName };
    });
  } catch (e) {
    if (isUniqueViolation(e, "users_username_unique")) throw usernameTaken();
    throw e;
  }
}

const FIELDS = ["username", "fullName", "position", "departmentId"] as const;

/** แก้ไขข้อมูลผู้ใช้และบทบาท (กันลดสิทธิ์แอดมินคนสุดท้าย และกันเปลี่ยนบทบาทตัวเอง) */
export async function updateUser(admin: User, userId: string, raw: unknown) {
  assertAdmin(admin);
  const input = userInput.parse(raw);
  try {
    return await getDb().transaction(async (tx) => {
      const { target, isLastActiveAdmin } = await lockForAdminChange(tx, admin, userId);
      const roleChanged = input.role !== target.role;
      if (roleChanged && input.role !== "admin" && isLastActiveAdmin) throw lastAdmin();
      if (roleChanged && target.id === admin.id) {
        throw Errors.forbidden("เปลี่ยนบทบาทของตัวเองไม่ได้ ให้ผู้ดูแลระบบคนอื่นเปลี่ยนให้");
      }
      if (input.departmentId !== target.departmentId) await assertDepartment(tx, input.departmentId);

      const changes: Record<string, { from: unknown; to: unknown }> = {};
      for (const k of FIELDS) {
        if (input[k] !== target[k]) changes[k] = { from: target[k], to: input[k] };
      }
      if (!roleChanged && !Object.keys(changes).length) {
        return { id: target.id, changed: false };
      }
      const [u] = await tx.update(users).set(input).where(eq(users.id, target.id)).returning();
      const t = { type: "user", id: u.id, label: userLabel(u) };
      if (Object.keys(changes).length) await logAdminAction(tx, admin, "user.update", t, { changes });
      if (roleChanged) await logAdminAction(tx, admin, "user.role", t, { from: target.role, to: u.role });
      return { id: u.id, changed: true };
    });
  } catch (e) {
    if (isUniqueViolation(e, "users_username_unique")) throw usernameTaken();
    throw e;
  }
}

/**
 * ปิด/เปิดการใช้งาน (แทนการลบ เพื่อเก็บประวัติครุภัณฑ์ไว้)
 * ปิดแล้ว: ออกจากระบบทุกอุปกรณ์ทันที เข้าสู่ระบบ/เชื่อม LINE ไม่ได้ และยกเลิกรหัสเชื่อมบัญชีที่ค้างอยู่
 */
export async function setUserActive(admin: User, userId: string, raw: unknown) {
  assertAdmin(admin);
  const { active } = activeInput.parse(raw);
  return getDb().transaction(async (tx) => {
    const { target, isLastActiveAdmin } = await lockForAdminChange(tx, admin, userId);
    if (target.active === active) return { id: target.id, active, changed: false };
    const t = { type: "user", id: target.id, label: userLabel(target) };
    if (!active) {
      if (isLastActiveAdmin) throw lastAdmin();
      if (target.id === admin.id) throw Errors.forbidden("ปิดการใช้งานบัญชีของตัวเองไม่ได้");
      await tx
        .update(users)
        .set({ active: false, linkCodeHash: null, linkCodeExpiresAt: null, linkFailedAttempts: 0 })
        .where(eq(users.id, target.id));
      const ended = await tx
        .delete(sessions)
        .where(eq(sessions.userId, target.id))
        .returning({ id: sessions.id });
      await logAdminAction(tx, admin, "user.deactivate", t, { sessionsEnded: ended.length });
    } else {
      await tx.update(users).set({ active: true }).where(eq(users.id, target.id));
      await logAdminAction(tx, admin, "user.reactivate", t);
    }
    return { id: target.id, active, changed: true };
  });
}

/**
 * ออกรหัสเชื่อมบัญชี LINE (ใช้ครั้งเดียว อายุ 7 วัน) — รหัสคืนให้แสดงครั้งเดียว เก็บเฉพาะ hash
 * ใช้ได้ทั้งผู้ที่ยังไม่เชื่อม และผู้ที่ต้องการเปลี่ยนไปใช้ LINE บัญชีอื่น
 */
export async function issueLinkCode(admin: User, userId: string) {
  assertAdmin(admin);
  return getDb().transaction(async (tx) => {
    const { target } = await lockForAdminChange(tx, admin, userId);
    if (!target.active) {
      throw Errors.conflict("inactive", "ผู้ใช้นี้ถูกปิดการใช้งานอยู่ เปิดการใช้งานก่อนจึงออกรหัสได้");
    }
    const { code, expiresAt } = await writeLinkCode(tx, target.id);
    // ไม่บันทึกตัวรหัสลง log
    await logAdminAction(tx, admin, "user.link_code", { type: "user", id: target.id, label: userLabel(target) }, {
      expiresAt: expiresAt.toISOString(),
    });
    return { code, expiresAt, username: target.username, fullName: target.fullName };
  });
}

/**
 * ยกเลิกการเชื่อม LINE ของผู้ใช้คนอื่น (เช่น ผูกผิดคน)
 * ลบ session ของผู้ใช้นั้นทั้งหมดด้วย เพราะคนที่ผูกผิดอาจกำลังล็อกอินเป็นผู้ใช้นี้อยู่
 */
export async function unlinkUserLine(admin: User, userId: string) {
  assertAdmin(admin);
  return getDb().transaction(async (tx) => {
    const { target } = await lockForAdminChange(tx, admin, userId);
    if (target.id === admin.id) {
      throw Errors.forbidden("ยกเลิกการเชื่อม LINE ของตัวเองได้ที่หน้าบัญชี");
    }
    if (!target.lineUserId) throw Errors.conflict("not_linked", "ผู้ใช้นี้ยังไม่ได้เชื่อม LINE");
    await tx
      .update(users)
      .set({ lineUserId: null, lineDisplayName: null, lineLinkedAt: null })
      .where(eq(users.id, target.id));
    const ended = await tx
      .delete(sessions)
      .where(eq(sessions.userId, target.id))
      .returning({ id: sessions.id });
    await logAdminAction(tx, admin, "user.unlink_line", { type: "user", id: target.id, label: userLabel(target) }, {
      lineDisplayName: target.lineDisplayName,
      sessionsEnded: ended.length,
    });
    return { id: target.id };
  });
}
