import { and, asc, count, eq, ilike, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { getDb, type DbOrTx } from "@/db";
import {
  assetEvents,
  assets,
  assetTypes,
  departments,
  rooms,
  transferRequests,
  users,
  type Asset,
  type User,
} from "@/db/schema";
import { Errors, isUniqueViolation } from "@/lib/errors";
import { roomLabel } from "@/lib/format";
import { logAdminAction, userLabel } from "./audit";
import { disposedError, findPending, lockActiveRoom, lockAsset } from "./commands";
import { assertAdmin } from "./permissions";

/*
 * หน้าแอดมิน: เพิ่ม/แก้ไข/ย้าย/เปลี่ยนผู้รับผิดชอบ/จำหน่ายครุภัณฑ์
 * - ทุกฟังก์ชันตรวจสิทธิ์เอง (assertAdmin) และบันทึก admin_audit_log ใน transaction เดียวกัน
 * - การเปลี่ยนห้องหรือผู้รับผิดชอบบันทึกลง asset_events เหมือนการย้าย/ส่งต่อปกติ (ผู้ทำรายการ = ผู้ดูแลระบบ)
 * - ไม่ลบครุภัณฑ์ ใช้จำหน่ายออก (disposed_at) แทน เพื่อให้ประวัติยังอยู่
 */

const custodian = alias(users, "custodian");
const disposer = alias(users, "disposer");

const assetNotFound = () => Errors.notFound("ไม่พบครุภัณฑ์นี้");
export const assetCodeTaken = () =>
  Errors.conflict("asset_code_taken", "มีเลขครุภัณฑ์นี้ในระบบแล้ว ตรวจสอบรายการครุภัณฑ์หรือใช้เลขอื่น");
const pendingBlocks = () =>
  Errors.conflict(
    "pending_exists",
    "ครุภัณฑ์ชิ้นนี้มีคำขอส่งต่อที่รอตอบรับอยู่ ยกเลิกคำขอก่อน (หรือรอผู้รับตอบ) จึงทำรายการนี้ได้",
  );

const reason = z
  .string({ error: "กรุณาระบุเหตุผล" })
  .trim()
  .min(1, "กรุณาระบุเหตุผล")
  .max(500, "เหตุผลยาวได้ไม่เกิน 500 ตัวอักษร");
const idemKey = z.string({ error: "ไม่มีรหัสรายการ ลองเปิดหน้านี้ใหม่" }).min(8).max(100);

export const assetCodeSchema = z
  .string({ error: "กรอกเลขครุภัณฑ์" })
  .trim()
  .min(1, "กรอกเลขครุภัณฑ์")
  .max(60, "เลขครุภัณฑ์ยาวได้ไม่เกิน 60 ตัวอักษร");
export const assetNameSchema = z
  .string({ error: "กรอกชื่อครุภัณฑ์" })
  .trim()
  .min(1, "กรอกชื่อครุภัณฑ์")
  .max(200, "ชื่อครุภัณฑ์ยาวได้ไม่เกิน 200 ตัวอักษร");
const typeKey = z.string({ error: "เลือกประเภท" }).trim().min(1, "เลือกประเภท");

export const assetCreateInput = z.object({
  code: assetCodeSchema,
  name: assetNameSchema,
  typeKey,
  roomId: z.number({ error: "เลือกห้อง" }).int().positive("เลือกห้อง"),
  custodianId: z.uuid("เลือกผู้รับผิดชอบ"),
});
/** แก้ไขข้อมูลทั่วไป (ห้องและผู้รับผิดชอบเปลี่ยนผ่าน move / reassign เท่านั้น เพื่อให้มีประวัติ) */
export const assetUpdateInput = z.object({ code: assetCodeSchema, name: assetNameSchema, typeKey });
export const adminMoveInput = z.object({
  toRoomId: z.number({ error: "เลือกห้อง" }).int().positive("เลือกห้อง"),
  reason,
  idempotencyKey: idemKey,
});
export const adminReassignInput = z.object({
  toUserId: z.uuid("เลือกผู้รับผิดชอบคนใหม่"),
  reason,
  idempotencyKey: idemKey,
});
export const disposeInput = z.object({ reason });

/* ---------------------------- อ่าน ---------------------------- */

export const ADMIN_ASSET_STATUS = {
  active: "ใช้งานอยู่",
  disposed: "จำหน่ายแล้ว",
  all: "ทั้งหมด",
} as const;
export type AdminAssetStatus = keyof typeof ADMIN_ASSET_STATUS;

export type AdminAssetFilters = {
  q?: string;
  status?: AdminAssetStatus;
  type?: string;
  roomId?: number;
  limit?: number;
};

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

/** รายการครุภัณฑ์ทุกสาขาสำหรับหน้าแอดมิน (ค้นหาได้ กรองสถานะจำหน่าย) — query เดียว ไม่มี N+1 */
export async function listAssetsForAdmin(admin: User, f: AdminAssetFilters = {}) {
  assertAdmin(admin);
  const db = getDb();
  const status = f.status ?? "active";
  const conds: (SQL | undefined)[] = [
    status === "active" ? isNull(assets.disposedAt) : status === "disposed" ? isNotNull(assets.disposedAt) : undefined,
  ];
  const q = f.q?.trim();
  if (q) {
    const p = `%${escapeLike(q)}%`;
    conds.push(
      or(
        ilike(assets.code, p),
        ilike(assets.name, p),
        ilike(rooms.code, p),
        ilike(rooms.name, p),
        ilike(custodian.fullName, p),
        ilike(custodian.username, p),
      ),
    );
  }
  if (f.type) conds.push(eq(assets.typeKey, f.type));
  if (f.roomId) conds.push(eq(assets.roomId, f.roomId));
  const where = and(...conds);
  const limit = Math.min(Math.max(f.limit ?? 100, 1), 1000);

  const [rows, [totals]] = await Promise.all([
    db
      .select({
        id: assets.id,
        code: assets.code,
        name: assets.name,
        type: assets.typeKey,
        roomCode: rooms.code,
        roomActive: rooms.active,
        departmentName: departments.name,
        custodian: {
          id: custodian.id,
          fullName: custodian.fullName,
          avatarBg: custodian.avatarBg,
          avatarFg: custodian.avatarFg,
        },
        disposedAt: assets.disposedAt,
        pending: sql<boolean>`${transferRequests.id} is not null`,
      })
      .from(assets)
      .innerJoin(rooms, eq(rooms.id, assets.roomId))
      .innerJoin(departments, eq(departments.id, rooms.departmentId))
      .innerJoin(custodian, eq(custodian.id, assets.custodianId))
      // คำขอที่รอตอบมีได้ครั้งละหนึ่งต่อชิ้น (partial unique index) จึง join แล้วไม่ซ้ำแถว
      .leftJoin(
        transferRequests,
        and(eq(transferRequests.assetId, assets.id), eq(transferRequests.status, "pending")),
      )
      .where(where)
      .orderBy(asc(rooms.code), asc(assets.code))
      .limit(limit + 1),
    db
      .select({ total: count(assets.id) })
      .from(assets)
      .innerJoin(rooms, eq(rooms.id, assets.roomId))
      .innerJoin(custodian, eq(custodian.id, assets.custodianId))
      .where(where),
  ]);
  return { rows: rows.slice(0, limit), hasMore: rows.length > limit, total: totals?.total ?? 0 };
}

export type AdminAssetRow = Awaited<ReturnType<typeof listAssetsForAdmin>>["rows"][number];

export async function countAssetsForAdmin(admin: User) {
  assertAdmin(admin);
  const [r] = await getDb()
    .select({
      active: sql<number>`count(*) filter (where ${assets.disposedAt} is null)::int`,
      disposed: sql<number>`count(*) filter (where ${assets.disposedAt} is not null)::int`,
    })
    .from(assets);
  return r;
}

export async function getAssetForAdmin(admin: User, assetId: string) {
  assertAdmin(admin);
  if (!z.uuid().safeParse(assetId).success) throw assetNotFound();
  const db = getDb();
  const [a] = await db
    .select({
      asset: assets,
      typeLabel: assetTypes.label,
      room: rooms,
      departmentName: departments.name,
      custodian: {
        id: custodian.id,
        fullName: custodian.fullName,
        username: custodian.username,
        active: custodian.active,
        avatarBg: custodian.avatarBg,
        avatarFg: custodian.avatarFg,
      },
      disposedBy: { id: disposer.id, fullName: disposer.fullName },
    })
    .from(assets)
    .innerJoin(assetTypes, eq(assetTypes.key, assets.typeKey))
    .innerJoin(rooms, eq(rooms.id, assets.roomId))
    .innerJoin(departments, eq(departments.id, rooms.departmentId))
    .innerJoin(custodian, eq(custodian.id, assets.custodianId))
    .leftJoin(disposer, eq(disposer.id, assets.disposedBy))
    .where(eq(assets.id, assetId));
  if (!a) throw assetNotFound();
  const toUser = alias(users, "to_user");
  const [pending] = await db
    .select({
      id: transferRequests.id,
      createdAt: transferRequests.createdAt,
      toUser: { id: toUser.id, fullName: toUser.fullName },
    })
    .from(transferRequests)
    .innerJoin(toUser, eq(toUser.id, transferRequests.toUserId))
    .where(and(eq(transferRequests.assetId, assetId), eq(transferRequests.status, "pending")))
    .limit(1);
  return { ...a, pending: pending ?? null };
}

/** ตัวเลือกในฟอร์ม: ห้องที่ใช้งานอยู่ ประเภททั้งหมด และผู้ใช้ที่ใช้งานอยู่ (จัดกลุ่มตามสาขาในหน้า) */
export async function listAssetFormOptions(admin: User) {
  assertAdmin(admin);
  const db = getDb();
  const [roomRows, typeRows, userRows] = await Promise.all([
    db
      .select({ id: rooms.id, code: rooms.code, name: rooms.name, departmentName: departments.name })
      .from(rooms)
      .innerJoin(departments, eq(departments.id, rooms.departmentId))
      .where(eq(rooms.active, true))
      .orderBy(asc(departments.id), asc(rooms.code)),
    db.select({ key: assetTypes.key, label: assetTypes.label }).from(assetTypes).orderBy(asc(assetTypes.sort), asc(assetTypes.key)),
    db
      .select({
        id: users.id,
        fullName: users.fullName,
        username: users.username,
        departmentName: departments.name,
      })
      .from(users)
      .innerJoin(departments, eq(departments.id, users.departmentId))
      .where(eq(users.active, true))
      .orderBy(asc(departments.id), asc(users.fullName)),
  ]);
  return { rooms: roomRows, types: typeRows, users: userRows };
}

export type AssetFormOptions = Awaited<ReturnType<typeof listAssetFormOptions>>;

/* ---------------------------- เขียน ---------------------------- */

const assetAuditLabel = (a: Pick<Asset, "code" | "name">) => `${a.name} (${a.code})`;

async function lockAssetType(tx: DbOrTx, key: string) {
  // share: กันลบประเภทนี้พร้อมกันระหว่างเพิ่ม/แก้ไข
  const [t] = await tx.select().from(assetTypes).where(eq(assetTypes.key, key)).for("share");
  if (!t) throw Errors.invalid("ไม่พบประเภทนี้ เลือกประเภทใหม่");
  return t;
}

async function lockActiveUser(tx: DbOrTx, userId: string) {
  // share: กันปิดการใช้งานผู้ใช้พร้อมกันระหว่างมอบหมาย
  const [u] = await tx.select().from(users).where(eq(users.id, userId)).for("share");
  if (!u || !u.active) throw Errors.invalid("ไม่พบผู้รับผิดชอบนี้ หรือถูกปิดการใช้งานแล้ว เลือกคนใหม่");
  return u;
}

async function lockAdminAsset(tx: DbOrTx, assetId: string) {
  if (!z.uuid().safeParse(assetId).success) throw assetNotFound();
  return lockAsset(tx, assetId);
}

/** เพิ่มครุภัณฑ์ใหม่ บันทึกประวัติ "created" เป็นรายการแรก */
export async function createAsset(admin: User, raw: unknown) {
  assertAdmin(admin);
  const input = assetCreateInput.parse(raw);
  try {
    return await getDb().transaction(async (tx) => {
      await lockAssetType(tx, input.typeKey);
      const room = await lockActiveRoom(tx, input.roomId);
      const u = await lockActiveUser(tx, input.custodianId);
      const [a] = await tx.insert(assets).values(input).returning();
      await tx.insert(assetEvents).values({
        assetId: a.id,
        kind: "created",
        actorId: admin.id,
        toRoomId: room.id,
        toUserId: u.id,
      });
      await logAdminAction(tx, admin, "asset.create", { type: "asset", id: a.id, label: assetAuditLabel(a) }, {
        room: room.code,
        custodian: userLabel(u),
        typeKey: a.typeKey,
      });
      return { id: a.id, code: a.code };
    });
  } catch (e) {
    if (isUniqueViolation(e, "assets_code_unique")) throw assetCodeTaken();
    throw e;
  }
}

const ASSET_FIELDS = ["code", "name", "typeKey"] as const;

/** แก้ไขเลขครุภัณฑ์ ชื่อ ประเภท (บันทึกค่าก่อน/หลังใน admin_audit_log) */
export async function updateAsset(admin: User, assetId: string, raw: unknown) {
  assertAdmin(admin);
  const input = assetUpdateInput.parse(raw);
  try {
    return await getDb().transaction(async (tx) => {
      const asset = await lockAdminAsset(tx, assetId);
      if (asset.disposedAt) throw disposedReadOnly();
      const changes: Record<string, { from: unknown; to: unknown }> = {};
      for (const k of ASSET_FIELDS) {
        if (input[k] !== asset[k]) changes[k] = { from: asset[k], to: input[k] };
      }
      if (!Object.keys(changes).length) return { id: asset.id, changed: false };
      if (changes.typeKey) await lockAssetType(tx, input.typeKey);
      const [a] = await tx
        .update(assets)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(assets.id, asset.id))
        .returning();
      await logAdminAction(tx, admin, "asset.update", { type: "asset", id: a.id, label: assetAuditLabel(a) }, { changes });
      return { id: a.id, changed: true };
    });
  } catch (e) {
    if (isUniqueViolation(e, "assets_code_unique")) throw assetCodeTaken();
    throw e;
  }
}

const disposedReadOnly = () =>
  Errors.conflict("disposed", "ครุภัณฑ์ชิ้นนี้จำหน่ายออกแล้ว แก้ไขหรือทำรายการต่อไม่ได้");

/**
 * ผู้ดูแลระบบย้ายห้อง: บันทึก room_moved (ผู้ทำรายการ = ผู้ดูแลระบบ) เหมือนการย้ายปกติ
 * กดซ้ำด้วยรหัสรายการเดิมไม่สร้างประวัติซ้ำ
 */
export async function adminMoveAsset(admin: User, assetId: string, raw: unknown) {
  assertAdmin(admin);
  const input = adminMoveInput.parse(raw);
  const key = `admin-move:${admin.id}:${input.idempotencyKey}`;
  return getDb().transaction(async (tx) => {
    const asset = await lockAdminAsset(tx, assetId);
    const [dup] = await tx.select().from(assetEvents).where(eq(assetEvents.idempotencyKey, key));
    if (dup) return { duplicate: true, assetId: asset.id, roomId: dup.toRoomId };
    if (asset.disposedAt) throw disposedError();
    if (await findPending(tx, asset.id)) throw pendingBlocks();
    const room = await lockActiveRoom(tx, input.toRoomId);
    if (room.id === asset.roomId) throw Errors.invalid("ครุภัณฑ์อยู่ห้องนี้อยู่แล้ว");
    const [fromRoom] = await tx.select().from(rooms).where(eq(rooms.id, asset.roomId));

    await tx.insert(assetEvents).values({
      assetId: asset.id,
      kind: "room_moved",
      actorId: admin.id,
      fromRoomId: asset.roomId,
      toRoomId: room.id,
      fromUserId: asset.custodianId,
      toUserId: asset.custodianId,
      reason: input.reason,
      idempotencyKey: key,
    });
    await tx.update(assets).set({ roomId: room.id, updatedAt: new Date() }).where(eq(assets.id, asset.id));
    await logAdminAction(tx, admin, "asset.move", { type: "asset", id: asset.id, label: assetAuditLabel(asset) }, {
      from: roomLabel(fromRoom),
      to: roomLabel(room),
      reason: input.reason,
    });
    return { duplicate: false, assetId: asset.id, roomId: room.id };
  });
}

/**
 * ผู้ดูแลระบบเปลี่ยนผู้รับผิดชอบโดยตรง (ไม่ต้องรอตอบรับ): บันทึก custodian_changed
 * ห้องคงเดิม กดซ้ำด้วยรหัสรายการเดิมไม่สร้างประวัติซ้ำ
 */
export async function adminReassignAsset(admin: User, assetId: string, raw: unknown) {
  assertAdmin(admin);
  const input = adminReassignInput.parse(raw);
  const key = `admin-reassign:${admin.id}:${input.idempotencyKey}`;
  return getDb().transaction(async (tx) => {
    const asset = await lockAdminAsset(tx, assetId);
    const [dup] = await tx.select().from(assetEvents).where(eq(assetEvents.idempotencyKey, key));
    if (dup) return { duplicate: true, assetId: asset.id, custodianId: dup.toUserId };
    if (asset.disposedAt) throw disposedError();
    if (await findPending(tx, asset.id)) throw pendingBlocks();
    if (input.toUserId === asset.custodianId) throw Errors.invalid("ผู้ใช้นี้เป็นผู้รับผิดชอบอยู่แล้ว");
    const to = await lockActiveUser(tx, input.toUserId);
    const [from] = await tx.select().from(users).where(eq(users.id, asset.custodianId));

    await tx.insert(assetEvents).values({
      assetId: asset.id,
      kind: "custodian_changed",
      actorId: admin.id,
      fromRoomId: asset.roomId,
      toRoomId: asset.roomId,
      fromUserId: asset.custodianId,
      toUserId: to.id,
      reason: input.reason,
      idempotencyKey: key,
    });
    await tx.update(assets).set({ custodianId: to.id, updatedAt: new Date() }).where(eq(assets.id, asset.id));
    await logAdminAction(tx, admin, "asset.reassign", { type: "asset", id: asset.id, label: assetAuditLabel(asset) }, {
      from: userLabel(from),
      to: userLabel(to),
      reason: input.reason,
    });
    return { duplicate: false, assetId: asset.id, custodianId: to.id };
  });
}

/**
 * ผู้ดูแลระบบยกเลิกคำขอส่งต่อที่รอตอบ (เช่น ก่อนย้าย/เปลี่ยนผู้รับผิดชอบ/จำหน่าย)
 * บันทึก transfer_cancelled เหมือนผู้ส่งยกเลิกเอง โดยผู้ทำรายการ = ผู้ดูแลระบบ
 */
export async function adminCancelTransfer(admin: User, assetId: string) {
  assertAdmin(admin);
  if (!z.uuid().safeParse(assetId).success) throw assetNotFound();
  return getDb().transaction(async (tx) => {
    // ล็อกคำขอก่อนครุภัณฑ์ ลำดับเดียวกับการตอบรับคำขอ (acceptTransfer) กัน deadlock
    const [req] = await tx
      .select()
      .from(transferRequests)
      .where(and(eq(transferRequests.assetId, assetId), eq(transferRequests.status, "pending")))
      .for("update");
    const asset = await lockAdminAsset(tx, assetId);
    if (!req) throw Errors.conflict("no_pending", "ไม่มีคำขอส่งต่อที่รอตอบรับแล้ว");
    await tx
      .update(transferRequests)
      .set({ status: "cancelled", respondedAt: new Date() })
      .where(eq(transferRequests.id, req.id));
    await tx.insert(assetEvents).values({
      assetId: asset.id,
      kind: "transfer_cancelled",
      actorId: admin.id,
      fromRoomId: req.fromRoomId,
      toRoomId: req.toRoomId,
      fromUserId: req.fromUserId,
      toUserId: req.toUserId,
      requestId: req.id,
    });
    await logAdminAction(
      tx,
      admin,
      "asset.cancel_transfer",
      { type: "asset", id: asset.id, label: assetAuditLabel(asset) },
      { requestId: req.id },
    );
    return { assetId: asset.id, requestId: req.id };
  });
}

/**
 * จำหน่ายออก (ไม่ลบ ประวัติยังอยู่ ย้อนกลับจากหน้าเว็บไม่ได้)
 * ทำไม่ได้ระหว่างมีคำขอส่งต่อที่รอตอบ — ยกเลิกคำขอก่อน
 * จำหน่ายซ้ำ (กดซ้ำ) คืนผลเดิม ไม่บันทึกซ้ำ
 */
export async function disposeAsset(admin: User, assetId: string, raw: unknown) {
  assertAdmin(admin);
  const input = disposeInput.parse(raw);
  return getDb().transaction(async (tx) => {
    const asset = await lockAdminAsset(tx, assetId);
    if (asset.disposedAt) return { alreadyDone: true, assetId: asset.id, disposedAt: asset.disposedAt };
    if (await findPending(tx, asset.id)) throw pendingBlocks();
    const now = new Date();
    await tx
      .update(assets)
      .set({ disposedAt: now, disposedReason: input.reason, disposedBy: admin.id, updatedAt: now })
      .where(eq(assets.id, asset.id));
    await tx.insert(assetEvents).values({
      assetId: asset.id,
      kind: "disposed",
      actorId: admin.id,
      fromRoomId: asset.roomId,
      fromUserId: asset.custodianId,
      reason: input.reason,
      idempotencyKey: `dispose:${asset.id}`,
    });
    await logAdminAction(tx, admin, "asset.dispose", { type: "asset", id: asset.id, label: assetAuditLabel(asset) }, {
      reason: input.reason,
    });
    return { alreadyDone: false, assetId: asset.id, disposedAt: now };
  });
}
