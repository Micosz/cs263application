import { and, asc, count, eq, isNull, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DbOrTx } from "@/db";
import { assets, assetTypes, departments, rooms, transferRequests, type User } from "@/db/schema";
import { Errors, isUniqueViolation } from "@/lib/errors";
import { roomLabel } from "@/lib/format";
import { hasTypeImage } from "@/lib/type-images";
import { logAdminAction } from "./audit";
import { assertAdmin } from "./permissions";

/*
 * หน้าแอดมิน: จัดการห้องและประเภทครุภัณฑ์
 * ทุกฟังก์ชันรับผู้ดูแลระบบที่ล็อกอินอยู่เป็นตัวแรกและตรวจสิทธิ์เองเสมอ (แม้หน้า/API ตรวจแล้ว)
 * การเปลี่ยนแปลงทุกครั้งบันทึกลง admin_audit_log ใน transaction เดียวกัน
 */

const roomNotFound = () => Errors.notFound("ไม่พบห้องนี้");
const roomCodeTaken = () =>
  Errors.conflict("room_code_taken", "มีเลขห้องนี้ในสาขานี้แล้ว ตรวจสอบรายการห้องหรือใช้เลขอื่น");

export const roomInput = z.object({
  code: z
    .string({ error: "กรอกเลขห้อง" })
    .trim()
    .min(1, "กรอกเลขห้อง")
    .max(30, "เลขห้องยาวได้ไม่เกิน 30 ตัวอักษร"),
  name: z.string().trim().max(120, "ชื่อห้องยาวได้ไม่เกิน 120 ตัวอักษร").default(""),
  departmentId: z.number({ error: "เลือกสาขา" }).int().positive("เลือกสาขา"),
});

export const roomActiveInput = z.object({
  active: z.boolean({ error: "ไม่ระบุสถานะการใช้งาน" }),
});

export const ADMIN_ROOM_FILTERS = {
  active: "ใช้งานอยู่",
  inactive: "ปิดการใช้งาน",
} as const;
export type AdminRoomFilter = keyof typeof ADMIN_ROOM_FILTERS;

/* ---------------------------- ห้อง: อ่าน ---------------------------- */

function adminRoomSelect() {
  return getDb()
    .select({
      id: rooms.id,
      code: rooms.code,
      name: rooms.name,
      active: rooms.active,
      departmentId: rooms.departmentId,
      departmentName: departments.name,
      /** ครุภัณฑ์ที่ยังไม่จำหน่ายในห้องนี้ */
      assetCount: sql<number>`(select count(*)::int from assets where assets.room_id = ${rooms.id} and assets.disposed_at is null)`,
      disposedCount: sql<number>`(select count(*)::int from assets where assets.room_id = ${rooms.id} and assets.disposed_at is not null)`,
      /** คำขอส่งต่อที่รอตอบและจะย้ายเข้าห้องนี้เมื่อตอบรับ */
      pendingInCount: sql<number>`(select count(*)::int from transfer_requests where transfer_requests.to_room_id = ${rooms.id} and transfer_requests.status = 'pending')`,
    })
    .from(rooms)
    .innerJoin(departments, eq(departments.id, rooms.departmentId))
    .$dynamic();
}

/** รายการห้องทั้งหมดสำหรับหน้าแอดมิน (ห้องที่ใช้งานอยู่ก่อน เรียงตามสาขาและเลขห้อง) */
export async function listRoomsForAdmin(admin: User, filter?: AdminRoomFilter) {
  assertAdmin(admin);
  const where: SQL | undefined =
    filter === "active" ? eq(rooms.active, true) : filter === "inactive" ? eq(rooms.active, false) : undefined;
  return adminRoomSelect()
    .where(where)
    .orderBy(sql`${rooms.active} desc`, asc(departments.id), asc(rooms.code));
}

export type AdminRoomRow = Awaited<ReturnType<typeof listRoomsForAdmin>>[number];

export async function getRoomForAdmin(admin: User, roomId: number) {
  assertAdmin(admin);
  if (!Number.isInteger(roomId) || roomId <= 0) throw roomNotFound();
  const [r] = await adminRoomSelect().where(eq(rooms.id, roomId));
  if (!r) throw roomNotFound();
  return r;
}

export async function countRoomsForAdmin(admin: User) {
  assertAdmin(admin);
  const [r] = await getDb()
    .select({
      active: sql<number>`count(*) filter (where ${rooms.active})::int`,
      inactive: sql<number>`count(*) filter (where not ${rooms.active})::int`,
    })
    .from(rooms);
  return r;
}

/* ---------------------------- ห้อง: เขียน ---------------------------- */

async function assertDepartment(tx: DbOrTx, departmentId: number) {
  const [d] = await tx.select().from(departments).where(eq(departments.id, departmentId));
  if (!d) throw Errors.invalid("ไม่พบสาขานี้ เลือกสาขาใหม่");
  return d;
}

async function lockRoom(tx: DbOrTx, roomId: number) {
  if (!Number.isInteger(roomId) || roomId <= 0) throw roomNotFound();
  const [r] = await tx.select().from(rooms).where(eq(rooms.id, roomId)).for("update");
  if (!r) throw roomNotFound();
  return r;
}

const roomAuditLabel = (r: { code: string; name: string }) => `ห้อง ${roomLabel(r)}`;

export async function createRoom(admin: User, raw: unknown) {
  assertAdmin(admin);
  const input = roomInput.parse(raw);
  try {
    return await getDb().transaction(async (tx) => {
      await assertDepartment(tx, input.departmentId);
      const [r] = await tx.insert(rooms).values(input).returning();
      await logAdminAction(tx, admin, "room.create", { type: "room", id: r.id, label: roomAuditLabel(r) }, {
        departmentId: r.departmentId,
      });
      return { id: r.id, code: r.code };
    });
  } catch (e) {
    if (isUniqueViolation(e, "rooms_department_code_uq")) throw roomCodeTaken();
    throw e;
  }
}

const ROOM_FIELDS = ["code", "name", "departmentId"] as const;

/** แก้ไขเลขห้อง ชื่อ สาขา (ประวัติเดิมอ้างห้องด้วย id จึงแสดงเลขห้องใหม่) */
export async function updateRoom(admin: User, roomId: number, raw: unknown) {
  assertAdmin(admin);
  const input = roomInput.parse(raw);
  try {
    return await getDb().transaction(async (tx) => {
      const room = await lockRoom(tx, roomId);
      if (input.departmentId !== room.departmentId) await assertDepartment(tx, input.departmentId);
      const changes: Record<string, { from: unknown; to: unknown }> = {};
      for (const k of ROOM_FIELDS) {
        if (input[k] !== room[k]) changes[k] = { from: room[k], to: input[k] };
      }
      if (!Object.keys(changes).length) return { id: room.id, changed: false };
      const [r] = await tx.update(rooms).set(input).where(eq(rooms.id, room.id)).returning();
      await logAdminAction(tx, admin, "room.update", { type: "room", id: r.id, label: roomAuditLabel(r) }, { changes });
      return { id: r.id, changed: true };
    });
  } catch (e) {
    if (isUniqueViolation(e, "rooms_department_code_uq")) throw roomCodeTaken();
    throw e;
  }
}

/**
 * ปิด/เปิดการใช้งานห้อง (แทนการลบ เพราะประวัติอ้างถึงห้อง)
 * ปิดได้เมื่อไม่มีครุภัณฑ์ที่ยังไม่จำหน่ายอยู่ในห้อง และไม่มีคำขอส่งต่อที่รอย้ายเข้าห้องนี้
 * ล็อกแถวห้องก่อนนับ: การย้าย/ส่งคำขอเข้าห้องล็อกห้องแบบ share (lockActiveRoom) จึงทำพร้อมกันไม่ได้
 */
export async function setRoomActive(admin: User, roomId: number, raw: unknown) {
  assertAdmin(admin);
  const { active } = roomActiveInput.parse(raw);
  return getDb().transaction(async (tx) => {
    const room = await lockRoom(tx, roomId);
    if (room.active === active) return { id: room.id, active, changed: false };
    const target = { type: "room", id: room.id, label: roomAuditLabel(room) };
    if (!active) {
      const [{ n }] = await tx
        .select({ n: count() })
        .from(assets)
        .where(and(eq(assets.roomId, room.id), isNull(assets.disposedAt)));
      if (n > 0) {
        throw Errors.conflict(
          "room_has_assets",
          `ห้องนี้ยังมีครุภัณฑ์ ${n} รายการ ย้ายครุภัณฑ์ออกหรือจำหน่ายออกก่อนจึงปิดการใช้งานห้องได้`,
        );
      }
      const [{ p }] = await tx
        .select({ p: count() })
        .from(transferRequests)
        .where(and(eq(transferRequests.toRoomId, room.id), eq(transferRequests.status, "pending")));
      if (p > 0) {
        throw Errors.conflict(
          "room_pending_in",
          `มีคำขอส่งต่อ ${p} รายการที่รอตอบรับและจะย้ายเข้าห้องนี้ รอให้ตอบหรือยกเลิกก่อนจึงปิดการใช้งานห้องได้`,
        );
      }
    }
    await tx.update(rooms).set({ active }).where(eq(rooms.id, room.id));
    await logAdminAction(tx, admin, active ? "room.reactivate" : "room.deactivate", target);
    return { id: room.id, active, changed: true };
  });
}

/* ---------------------------- ประเภทครุภัณฑ์ ---------------------------- */

const typeNotFound = () => Errors.notFound("ไม่พบประเภทครุภัณฑ์นี้");

const typeLabel = z
  .string({ error: "กรอกชื่อประเภท" })
  .trim()
  .min(1, "กรอกชื่อประเภท")
  .max(60, "ชื่อประเภทยาวได้ไม่เกิน 60 ตัวอักษร");
const typeSort = z
  .number({ error: "ลำดับต้องเป็นตัวเลข" })
  .int("ลำดับต้องเป็นจำนวนเต็ม")
  .min(0, "ลำดับต้องเป็น 0 ขึ้นไป")
  .max(9999, "ลำดับต้องไม่เกิน 9999");

/** รหัสประเภท: ตั้งครั้งเดียวตอนเพิ่ม แก้ภายหลังไม่ได้ (ครุภัณฑ์และชื่อไฟล์รูปอ้างถึง) */
export const assetTypeKeySchema = z
  .string({ error: "กรอกรหัสประเภท" })
  .trim()
  .toLowerCase()
  .min(1, "กรอกรหัสประเภท")
  .max(40, "รหัสประเภทยาวได้ไม่เกิน 40 ตัวอักษร")
  .regex(/^[a-z0-9-]+$/, "รหัสประเภทใช้ได้เฉพาะ a-z, 0-9 และขีด (-) เช่น air-con");

export const assetTypeCreateInput = z.object({ key: assetTypeKeySchema, label: typeLabel, sort: typeSort.default(0) });
/** แก้ไขได้เฉพาะชื่อและลำดับ (รหัสที่ส่งมาจะถูกตัดทิ้ง) */
export const assetTypeUpdateInput = z.object({ label: typeLabel, sort: typeSort });

/** ประเภททั้งหมด พร้อมจำนวนครุภัณฑ์ที่ใช้ประเภทนั้น (รวมที่จำหน่ายแล้ว เพราะยังอ้างถึงอยู่) */
export async function listAssetTypesForAdmin(admin: User) {
  assertAdmin(admin);
  const rows = await getDb()
    .select({
      key: assetTypes.key,
      label: assetTypes.label,
      sort: assetTypes.sort,
      assetCount: sql<number>`(select count(*)::int from assets where assets.type_key = ${assetTypes.key})`,
      activeCount: sql<number>`(select count(*)::int from assets where assets.type_key = ${assetTypes.key} and assets.disposed_at is null)`,
    })
    .from(assetTypes)
    .orderBy(asc(assetTypes.sort), asc(assetTypes.key));
  return rows.map((t) => ({ ...t, hasImage: hasTypeImage(t.key) }));
}

export type AdminAssetTypeRow = Awaited<ReturnType<typeof listAssetTypesForAdmin>>[number];

const typeAuditLabel = (t: { key: string; label: string }) => `${t.label} (${t.key})`;

export async function createAssetType(admin: User, raw: unknown) {
  assertAdmin(admin);
  const input = assetTypeCreateInput.parse(raw);
  try {
    return await getDb().transaction(async (tx) => {
      const [t] = await tx.insert(assetTypes).values(input).returning();
      await logAdminAction(tx, admin, "asset_type.create", { type: "asset_type", id: t.key, label: typeAuditLabel(t) }, {
        sort: t.sort,
      });
      return { key: t.key };
    });
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw Errors.conflict("type_key_taken", "มีรหัสประเภทนี้แล้ว ใช้รหัสอื่น");
    }
    throw e;
  }
}

async function lockAssetType(tx: DbOrTx, key: string) {
  const [t] = await tx.select().from(assetTypes).where(eq(assetTypes.key, key)).for("update");
  if (!t) throw typeNotFound();
  return t;
}

export async function updateAssetType(admin: User, key: string, raw: unknown) {
  assertAdmin(admin);
  const input = assetTypeUpdateInput.parse(raw);
  return getDb().transaction(async (tx) => {
    const t = await lockAssetType(tx, key);
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    if (input.label !== t.label) changes.label = { from: t.label, to: input.label };
    if (input.sort !== t.sort) changes.sort = { from: t.sort, to: input.sort };
    if (!Object.keys(changes).length) return { key: t.key, changed: false };
    const [u] = await tx.update(assetTypes).set(input).where(eq(assetTypes.key, t.key)).returning();
    await logAdminAction(tx, admin, "asset_type.update", { type: "asset_type", id: u.key, label: typeAuditLabel(u) }, {
      changes,
    });
    return { key: u.key, changed: true };
  });
}

/** ลบประเภทได้เฉพาะที่ยังไม่มีครุภัณฑ์ชิ้นใดใช้ (รวมชิ้นที่จำหน่ายแล้ว) */
export async function deleteAssetType(admin: User, key: string) {
  assertAdmin(admin);
  return getDb().transaction(async (tx) => {
    const t = await lockAssetType(tx, key);
    const [{ n }] = await tx.select({ n: count() }).from(assets).where(eq(assets.typeKey, t.key));
    if (n > 0) {
      throw Errors.conflict("type_in_use", `มีครุภัณฑ์ ${n} รายการใช้ประเภทนี้อยู่ จึงลบไม่ได้`);
    }
    await tx.delete(assetTypes).where(eq(assetTypes.key, t.key));
    await logAdminAction(tx, admin, "asset_type.delete", { type: "asset_type", id: t.key, label: typeAuditLabel(t) });
    return { key: t.key };
  });
}
