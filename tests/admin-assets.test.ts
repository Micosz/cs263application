import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/db";
import {
  adminAuditLog,
  assetEvents,
  assets,
  assetTypes,
  rooms,
  transferRequests,
  users,
  type User,
} from "@/db/schema";
import { parseCsv } from "@/lib/csv";
import { AppError } from "@/lib/errors";
import { describeEvent } from "@/lib/history";
import { transferRequestedMessage } from "@/lib/line/flex";
import { GENERIC_TYPE_IMAGE, TYPE_IMAGE_KEYS } from "@/lib/type-images";
import { startSession } from "@/lib/session";
import { POST as createRoomRoute } from "@/app/api/admin/rooms/route";
import { POST as updateRoomRoute } from "@/app/api/admin/rooms/[id]/route";
import { POST as roomActiveRoute } from "@/app/api/admin/rooms/[id]/active/route";
import { POST as createTypeRoute } from "@/app/api/admin/asset-types/route";
import { POST as updateTypeRoute } from "@/app/api/admin/asset-types/[key]/route";
import { POST as deleteTypeRoute } from "@/app/api/admin/asset-types/[key]/delete/route";
import { POST as createAssetRoute } from "@/app/api/admin/assets/route";
import { POST as updateAssetRoute } from "@/app/api/admin/assets/[id]/route";
import { POST as moveRoute } from "@/app/api/admin/assets/[id]/move/route";
import { POST as reassignRoute } from "@/app/api/admin/assets/[id]/reassign/route";
import { POST as cancelRoute } from "@/app/api/admin/assets/[id]/cancel-transfer/route";
import { POST as disposeRoute } from "@/app/api/admin/assets/[id]/dispose/route";
import { POST as importRoute } from "@/app/api/admin/assets/import/route";
import { GET as templateRoute } from "@/app/api/admin/assets/import/template/route";
import AdminRoomsPage from "@/app/(main)/admin/rooms/page";
import NewRoomPage from "@/app/(main)/admin/rooms/new/page";
import AdminRoomPage from "@/app/(main)/admin/rooms/[id]/page";
import AdminAssetTypesPage from "@/app/(main)/admin/asset-types/page";
import AdminAssetsPage from "@/app/(main)/admin/assets/page";
import NewAssetPage from "@/app/(main)/admin/assets/new/page";
import AdminAssetPage from "@/app/(main)/admin/assets/[id]/page";
import ImportAssetsPage from "@/app/(main)/admin/assets/import/page";
import {
  adminCancelTransfer,
  adminMoveAsset,
  adminReassignAsset,
  countAssetsForAdmin,
  createAsset,
  disposeAsset,
  getAssetForAdmin,
  listAssetFormOptions,
  listAssetsForAdmin,
  updateAsset,
} from "@/services/admin-assets";
import { importAssets } from "@/services/admin-import";
import {
  countRoomsForAdmin,
  createAssetType,
  createRoom,
  deleteAssetType,
  listAssetTypesForAdmin,
  listRoomsForAdmin,
  setRoomActive,
  updateAssetType,
  updateRoom,
} from "@/services/admin-rooms";
import { createTransfer, moveRoom, saveReview } from "@/services/commands";
import {
  getAssetDetail,
  getAssetHistory,
  getHomeSummary,
  listMyAssets,
  listRoomsForUser,
  listVisibleAssets,
} from "@/services/queries";
import { assetRow, key, resetFixture, type Fixture } from "./fixtures";

/* Route Handler อ่าน cookie ผ่าน next/headers จึงแทนด้วยกล่องเก็บ cookie ในหน่วยความจำ (ดู tests/admin.test.ts) */
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    has: (name: string) => jar.has(name),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers({ "x-pathname": "/admin" }),
}));

let f: Fixture;
let K: User; // ผู้ดูแลระบบ
beforeEach(async () => {
  f = await resetFixture();
  [K] = await getDb()
    .insert(users)
    .values({ username: "k", fullName: "คุณเค แอดมิน", departmentId: f.A.departmentId, role: "admin" })
    .returning();
  await getDb().insert(assetTypes).values({ key: "chair", label: "เก้าอี้", sort: 2 });
  jar.clear();
});
afterAll(closeDb);

async function loginAs(u: User | null) {
  jar.clear();
  if (u) await startSession(u.id, "dev");
}

const post = (body?: unknown) =>
  new Request("http://localhost/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
const ctx = (id: string | number) => ({ params: Promise.resolve({ id: String(id) }) });
const kctx = (k: string) => ({ params: Promise.resolve({ key: k }) });

async function expectAppError(p: Promise<unknown>, status: number, code?: string) {
  const err = await p.then(
    () => null,
    (e) => e,
  );
  expect(err).toBeInstanceOf(AppError);
  expect((err as AppError).status).toBe(status);
  if (code) expect((err as AppError).code).toBe(code);
}

const auditRows = (action?: string) =>
  getDb()
    .select()
    .from(adminAuditLog)
    .where(action ? eq(adminAuditLog.action, action) : undefined);
const events = (assetId: string, kind?: string) =>
  getDb()
    .select()
    .from(assetEvents)
    .where(kind ? and(eq(assetEvents.assetId, assetId), eq(assetEvents.kind, kind as never)) : eq(assetEvents.assetId, assetId));

const newAsset = () => ({ code: "  N-001  ", name: "โน้ตบุ๊กใหม่", typeKey: "laptop", roomId: f.r102.id, custodianId: f.B.id });
const pendingTransfer = () =>
  createTransfer(f.A, { assetId: f.laptop.id, toUserId: f.B.id, reason: "ส่งต่องาน", idempotencyKey: key() });

/* ---------------------------------------------------------------- */

describe("สิทธิ์: เฉพาะผู้ดูแลระบบ", () => {
  const allRoutes = () => [
    createRoomRoute(post({ code: "999", departmentId: f.A.departmentId })),
    updateRoomRoute(post({ code: "999", departmentId: f.A.departmentId }), ctx(f.r101.id)),
    roomActiveRoute(post({ active: false }), ctx(f.r102.id)),
    createTypeRoute(post({ key: "desk", label: "โต๊ะ" })),
    updateTypeRoute(post({ label: "x", sort: 1 }), kctx("laptop")),
    deleteTypeRoute(post(), kctx("chair")),
    createAssetRoute(post(newAsset())),
    updateAssetRoute(post({ code: "L-001", name: "x", typeKey: "laptop" }), ctx(f.laptop.id)),
    moveRoute(post({ toRoomId: f.r102.id, reason: "x", idempotencyKey: key() }), ctx(f.laptop.id)),
    reassignRoute(post({ toUserId: f.B.id, reason: "x", idempotencyKey: key() }), ctx(f.laptop.id)),
    cancelRoute(post(), ctx(f.laptop.id)),
    disposeRoute(post({ reason: "x" }), ctx(f.laptop.id)),
    importRoute(post({ csv: "code,name,type,room,custodian\nX-1,x,laptop,101,a", commit: true })),
    templateRoute(),
  ];

  it("ยังไม่ล็อกอิน: API ใหม่ทุกตัวตอบ 401", async () => {
    await loginAs(null);
    for (const res of await Promise.all(allRoutes())) expect(res.status).toBe(401);
  });

  it("บุคลากร (staff) เรียก API ใหม่ทุกตัวได้ 403 และไม่มีอะไรเปลี่ยน", async () => {
    await pendingTransfer();
    await loginAs(f.A);
    const responses = await Promise.all(allRoutes());
    for (const res of responses) {
      expect(res.status).toBe(403);
      expect((await res.json()).error).toBe("เฉพาะผู้ดูแลระบบเท่านั้น");
    }
    expect(await auditRows()).toHaveLength(0);
    expect(await getDb().select().from(rooms)).toHaveLength(3);
    expect(await getDb().select().from(assets)).toHaveLength(3);
    expect(await getDb().select().from(assetTypes)).toHaveLength(2);
    expect(await assetRow(f.laptop.id)).toMatchObject({ roomId: f.r101.id, custodianId: f.A.id, disposedAt: null });
  });

  it("service ตรวจสิทธิ์ซ้ำเอง: staff เรียกตรงก็ได้ 403", async () => {
    const calls: Promise<unknown>[] = [
      listRoomsForAdmin(f.A),
      countRoomsForAdmin(f.A),
      createRoom(f.A, { code: "999", departmentId: f.A.departmentId }),
      updateRoom(f.A, f.r101.id, { code: "999", departmentId: f.A.departmentId }),
      setRoomActive(f.A, f.r102.id, { active: false }),
      listAssetTypesForAdmin(f.A),
      createAssetType(f.A, { key: "desk", label: "โต๊ะ" }),
      updateAssetType(f.A, "laptop", { label: "x", sort: 1 }),
      deleteAssetType(f.A, "chair"),
      listAssetsForAdmin(f.A),
      countAssetsForAdmin(f.A),
      getAssetForAdmin(f.A, f.laptop.id),
      listAssetFormOptions(f.A),
      createAsset(f.A, newAsset()),
      updateAsset(f.A, f.laptop.id, { code: "L-001", name: "x", typeKey: "laptop" }),
      adminMoveAsset(f.A, f.laptop.id, { toRoomId: f.r102.id, reason: "x", idempotencyKey: key() }),
      adminReassignAsset(f.A, f.laptop.id, { toUserId: f.B.id, reason: "x", idempotencyKey: key() }),
      adminCancelTransfer(f.A, f.laptop.id),
      disposeAsset(f.A, f.laptop.id, { reason: "x" }),
      importAssets(f.A, { csv: "code\nx" }),
    ];
    for (const c of calls) await expectAppError(c, 403, "forbidden");
  });

  it("หน้าแอดมินใหม่ทุกหน้า: staff ได้ 404, แอดมินเปิดได้", async () => {
    const sp = Promise.resolve({});
    const pages = [
      () => AdminRoomsPage({ searchParams: sp }),
      () => NewRoomPage(),
      () => AdminRoomPage({ params: Promise.resolve({ id: String(f.r101.id) }), searchParams: sp }),
      () => AdminAssetTypesPage(),
      () => AdminAssetsPage({ searchParams: sp }),
      () => NewAssetPage(),
      () => AdminAssetPage({ params: Promise.resolve({ id: f.laptop.id }), searchParams: sp }),
      () => ImportAssetsPage(),
    ];
    await loginAs(f.A);
    for (const render of pages) {
      const err = await render().then(() => null, (e) => e);
      expect(String(err?.digest)).toContain("404");
    }
    await loginAs(K);
    for (const render of pages) expect(await render()).toBeTruthy();
  });

  it("ทุกหน้าใต้ /admin เรียก requireAdmin() และทุก API ใต้ /api/admin เรียก requireApiAdmin()", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
      );
    const pages = walk("src/app/(main)/admin").filter((p) => p.endsWith("page.tsx"));
    const routes = walk("src/app/api/admin").filter((p) => p.endsWith("route.ts"));
    expect(pages.length).toBeGreaterThanOrEqual(12);
    for (const p of pages) expect(readFileSync(p, "utf8"), p).toContain("await requireAdmin()");
    for (const r of routes) expect(readFileSync(r, "utf8"), r).toContain("await requireApiAdmin()");
  });
});

/* ---------------------------------------------------------------- */

describe("ห้อง", () => {
  it("เพิ่ม/แก้ไขห้อง: เลขห้องซ้ำในสาขาเดียวกันได้ 409 แต่ต่างสาขาได้ และบันทึกค่าก่อน/หลัง", async () => {
    await loginAs(K);
    const res = await createRoomRoute(post({ code: " 201 ", name: "ห้องประชุม", departmentId: f.A.departmentId }));
    expect(res.status).toBe(200);
    const { id } = await res.json();
    const [r] = await getDb().select().from(rooms).where(eq(rooms.id, id));
    expect(r).toMatchObject({ code: "201", name: "ห้องประชุม", active: true });

    const dup = await createRoomRoute(post({ code: "101", departmentId: f.A.departmentId }));
    expect(dup.status).toBe(409);
    expect((await dup.json()).error).toContain("มีเลขห้องนี้ในสาขานี้แล้ว");
    const otherDept = await createRoom(K, { code: "101", departmentId: f.M.departmentId });
    expect(otherDept.code).toBe("101");
    await expectAppError(updateRoom(K, id, { code: "102", departmentId: f.A.departmentId }), 409, "room_code_taken");

    const upd = await updateRoomRoute(post({ code: "201A", name: "ห้องประชุมเล็ก", departmentId: f.A.departmentId }), ctx(id));
    expect(upd.status).toBe(200);
    const [log] = await auditRows("room.update");
    expect(log).toMatchObject({ actorId: K.id, targetType: "room", targetId: String(id) });
    expect(log.details).toEqual({
      changes: { code: { from: "201", to: "201A" }, name: { from: "ห้องประชุม", to: "ห้องประชุมเล็ก" } },
    });
    expect(await auditRows("room.create")).toHaveLength(2);
  });

  it("ปิดการใช้งานห้องที่ยังมีครุภัณฑ์ไม่ได้ ห้องว่างปิดได้และเปิดกลับได้", async () => {
    await loginAs(K);
    const blocked = await roomActiveRoute(post({ active: false }), ctx(f.r101.id));
    expect(blocked.status).toBe(409);
    expect((await blocked.json()).error).toContain("ยังมีครุภัณฑ์ 2 รายการ");

    const ok = await roomActiveRoute(post({ active: false }), ctx(f.r102.id));
    expect(ok.status).toBe(200);
    const [r] = await getDb().select().from(rooms).where(eq(rooms.id, f.r102.id));
    expect(r.active).toBe(false);
    // ห้องที่ปิดแล้วไม่อยู่ในตัวเลือกห้องของการย้าย/ส่งต่อ และฟอร์มแอดมิน
    expect((await listRoomsForUser(f.A)).map((x) => x.code)).toEqual(["101"]);
    expect((await listAssetFormOptions(K)).rooms.map((x) => x.code)).not.toContain("102");

    await setRoomActive(K, f.r102.id, { active: true });
    expect((await listRoomsForUser(f.A)).map((x) => x.code)).toEqual(["101", "102"]);
    const actions = (await auditRows()).map((l) => l.action).sort();
    expect(actions).toEqual(["room.deactivate", "room.reactivate"]);
  });

  it("ปิดไม่ได้ระหว่างมีคำขอส่งต่อที่รอย้ายเข้าห้องนี้ ครุภัณฑ์ที่จำหน่ายแล้วไม่นับ", async () => {
    await createTransfer(f.A, { assetId: f.laptop.id, toUserId: f.B.id, toRoomId: f.r102.id, reason: "x", idempotencyKey: key() });
    await expectAppError(setRoomActive(K, f.r102.id, { active: false }), 409, "room_pending_in");

    // ห้อง 101: จำหน่ายทั้งสองชิ้นแล้วปิดห้องได้ (ต้องยกเลิกคำขอของชิ้นแรกก่อน)
    await adminCancelTransfer(K, f.laptop.id);
    await disposeAsset(K, f.laptop.id, { reason: "ชำรุด" });
    await disposeAsset(K, f.laptop2.id, { reason: "ชำรุด" });
    const r = await setRoomActive(K, f.r101.id, { active: false });
    expect(r.changed).toBe(true);
  });

  it("ห้องที่ปิดการใช้งานแล้วเลือกเป็นปลายทางในการย้าย/ส่งต่อปกติไม่ได้ แต่ประวัติเดิมยังแสดงเลขห้อง", async () => {
    await moveRoom(f.A, { assetId: f.laptop.id, toRoomId: f.r102.id, reason: "ย้ายชั่วคราว", idempotencyKey: key() });
    await moveRoom(f.A, { assetId: f.laptop.id, toRoomId: f.r101.id, reason: "ย้ายกลับ", idempotencyKey: key() });
    await setRoomActive(K, f.r102.id, { active: false });

    await expectAppError(
      moveRoom(f.A, { assetId: f.laptop.id, toRoomId: f.r102.id, reason: "x", idempotencyKey: key() }),
      409,
      "room_inactive",
    );
    await expectAppError(
      createTransfer(f.A, { assetId: f.laptop.id, toUserId: f.B.id, toRoomId: f.r102.id, reason: "x", idempotencyKey: key() }),
      409,
      "room_inactive",
    );
    await expectAppError(
      adminMoveAsset(K, f.laptop.id, { toRoomId: f.r102.id, reason: "x", idempotencyKey: key() }),
      409,
      "room_inactive",
    );
    await expectAppError(createAsset(K, newAsset()), 409, "room_inactive");
    const history = await getAssetHistory(f.laptop.id);
    expect(history.some((h) => h.kind === "room_moved" && h.toRoom === "102")).toBe(true);
  });
});

/* ---------------------------------------------------------------- */

describe("ประเภทครุภัณฑ์", () => {
  it("เพิ่มประเภท: รหัสเป็นตัวพิมพ์เล็ก รูปแบบผิดได้ 400 ซ้ำได้ 409", async () => {
    await loginAs(K);
    const res = await createTypeRoute(post({ key: " Air-Con ", label: "เครื่องปรับอากาศ", sort: 9 }));
    expect(res.status).toBe(200);
    expect((await res.json()).key).toBe("air-con");
    expect((await createTypeRoute(post({ key: "แอร์", label: "x" }))).status).toBe(400);
    expect((await createTypeRoute(post({ key: "air_con", label: "x" }))).status).toBe(400);
    const dup = await createTypeRoute(post({ key: "laptop", label: "x" }));
    expect(dup.status).toBe(409);
    expect((await dup.json()).error).toContain("มีรหัสประเภทนี้แล้ว");
    const [log] = await auditRows("asset_type.create");
    expect(log).toMatchObject({ targetType: "asset_type", targetId: "air-con", targetLabel: "เครื่องปรับอากาศ (air-con)" });
  });

  it("แก้ไขได้เฉพาะชื่อและลำดับ รหัสที่ส่งมาไม่ถูกใช้", async () => {
    await loginAs(K);
    const res = await updateTypeRoute(post({ key: "notebook", label: "โน้ตบุ๊ก/แล็ปท็อป", sort: 5 }), kctx("laptop"));
    expect(res.status).toBe(200);
    const types = await getDb().select().from(assetTypes);
    expect(types.map((t) => t.key).sort()).toEqual(["chair", "laptop"]);
    expect(types.find((t) => t.key === "laptop")).toMatchObject({ label: "โน้ตบุ๊ก/แล็ปท็อป", sort: 5 });
    expect((await assetRow(f.laptop.id)).typeKey).toBe("laptop");
    const [log] = await auditRows("asset_type.update");
    expect(log.details).toEqual({ changes: { label: { from: "โน้ตบุ๊ก", to: "โน้ตบุ๊ก/แล็ปท็อป" }, sort: { from: 0, to: 5 } } });
  });

  it("ลบได้เฉพาะประเภทที่ไม่มีครุภัณฑ์ใช้ (รวมชิ้นที่จำหน่ายแล้ว)", async () => {
    await loginAs(K);
    const inUse = await deleteTypeRoute(post(), kctx("laptop"));
    expect(inUse.status).toBe(409);
    expect((await inUse.json()).error).toContain("มีครุภัณฑ์ 3 รายการใช้ประเภทนี้อยู่");
    expect((await deleteTypeRoute(post(), kctx("chair"))).status).toBe(200);
    expect((await deleteTypeRoute(post(), kctx("chair"))).status).toBe(404);
    expect((await getDb().select().from(assetTypes)).map((t) => t.key)).toEqual(["laptop"]);
    expect(await auditRows("asset_type.delete")).toHaveLength(1);
  });

  it("ประเภทใหม่ที่ไม่มีรูป: ข้อความ LINE ใช้รูปทั่วไปแทนรูปที่ไม่มีอยู่จริง", () => {
    const data = {
      requestId: "r1",
      assetName: "แอร์",
      assetCode: "AC-1",
      fromName: "คุณเอ ทดสอบ",
      toName: "คุณบี ทดสอบ",
      fromRoom: "101",
      toRoom: null,
      reason: "x",
    };
    const opts = { baseUrl: "https://asset.example.test", requestUrl: "https://asset.example.test/requests/r1" };
    const heroUrl = (type: string) =>
      (transferRequestedMessage({ ...data, assetType: type }, opts).contents as { hero?: { url: string } }).hero?.url;
    expect(heroUrl("laptop")).toBe("https://asset.example.test/types/laptop.png");
    expect(heroUrl("air-con")).toBe("https://asset.example.test/types/generic.png");
    // ทุกประเภทที่ประกาศว่ามีรูป (และรูปทั่วไป) มีไฟล์จริงทั้ง svg และ png
    for (const k of [...TYPE_IMAGE_KEYS, GENERIC_TYPE_IMAGE]) {
      expect(existsSync(`public/types/${k}.svg`), k).toBe(true);
      expect(existsSync(`public/types/${k}.png`), k).toBe(true);
    }
  });
});

/* ---------------------------------------------------------------- */

describe("เพิ่ม/แก้ไขครุภัณฑ์", () => {
  it("เพิ่มครุภัณฑ์: ตัดช่องว่างเลข บันทึกประวัติ created และบันทึกแอดมิน ผู้รับผิดชอบเห็นทันที", async () => {
    await loginAs(K);
    const res = await createAssetRoute(post(newAsset()));
    expect(res.status).toBe(200);
    const { id } = await res.json();
    expect(await assetRow(id)).toMatchObject({ code: "N-001", roomId: f.r102.id, custodianId: f.B.id, disposedAt: null });
    const [ev] = await events(id);
    expect(ev).toMatchObject({ kind: "created", actorId: K.id, toRoomId: f.r102.id, toUserId: f.B.id });
    const [log] = await auditRows("asset.create");
    expect(log).toMatchObject({ actorId: K.id, targetType: "asset", targetId: id, targetLabel: "โน้ตบุ๊กใหม่ (N-001)" });
    expect((await listMyAssets(f.B)).rows.map((r) => r.code)).toEqual(["N-001"]);
    const [h] = await getAssetHistory(id);
    expect(describeEvent(h, f.B.id).text).toBe("เพิ่มเข้าระบบ ที่ห้อง 102 ผู้ดูแลคุณ");

    // เลขซ้ำ (แม้มีช่องว่าง) ได้ 409 ภาษาไทย
    const dup = await createAssetRoute(post({ ...newAsset(), code: " L-001" }));
    expect(dup.status).toBe(409);
    expect((await dup.json()).error).toContain("มีเลขครุภัณฑ์นี้ในระบบแล้ว");
  });

  it("เพิ่มครุภัณฑ์: ผู้รับผิดชอบที่ปิดการใช้งาน หรือประเภทที่ไม่มี ได้ 400", async () => {
    await getDb().update(users).set({ active: false }).where(eq(users.id, f.C.id));
    await expectAppError(createAsset(K, { ...newAsset(), custodianId: f.C.id }), 400);
    await expectAppError(createAsset(K, { ...newAsset(), typeKey: "nope" }), 400);
    expect(await getDb().select().from(assets)).toHaveLength(3);
  });

  it("แก้ไขเลข/ชื่อ/ประเภท: บันทึกค่าก่อน/หลังในบันทึกแอดมิน ไม่เปลี่ยนห้องหรือผู้ดูแล", async () => {
    await loginAs(K);
    const res = await updateAssetRoute(
      post({ code: "L-001X", name: "โน้ตบุ๊ก แก้ชื่อ", typeKey: "chair", roomId: f.r102.id, custodianId: f.B.id }),
      ctx(f.laptop.id),
    );
    expect(res.status).toBe(200);
    expect(await assetRow(f.laptop.id)).toMatchObject({
      code: "L-001X",
      name: "โน้ตบุ๊ก แก้ชื่อ",
      typeKey: "chair",
      roomId: f.r101.id,
      custodianId: f.A.id,
    });
    const [log] = await auditRows("asset.update");
    expect(log.details).toEqual({
      changes: {
        code: { from: "L-001", to: "L-001X" },
        name: { from: "โน้ตบุ๊ก ทดสอบ 1", to: "โน้ตบุ๊ก แก้ชื่อ" },
        typeKey: { from: "laptop", to: "chair" },
      },
    });
    await expectAppError(updateAsset(K, f.laptop.id, { code: "L-002", name: "x", typeKey: "laptop" }), 409, "asset_code_taken");
  });
});

/* ---------------------------------------------------------------- */

describe("ผู้ดูแลระบบย้ายห้อง / เปลี่ยนผู้รับผิดชอบ", () => {
  it("ย้ายห้อง: บันทึก room_moved (ผู้ทำรายการ = แอดมิน) พร้อมเหตุผล ผู้ดูแลคงเดิม กดซ้ำไม่ซ้ำ", async () => {
    await loginAs(K);
    const k = key();
    const body = { toRoomId: f.r102.id, reason: "ปรับปรุงห้อง 101", idempotencyKey: k };
    const res = await moveRoute(post(body), ctx(f.laptop.id));
    expect(res.status).toBe(200);
    expect(await assetRow(f.laptop.id)).toMatchObject({ roomId: f.r102.id, custodianId: f.A.id });
    const again = await adminMoveAsset(K, f.laptop.id, body);
    expect(again.duplicate).toBe(true);
    const evs = await events(f.laptop.id, "room_moved");
    expect(evs).toHaveLength(1);
    expect(evs[0]).toMatchObject({ actorId: K.id, fromRoomId: f.r101.id, toRoomId: f.r102.id, reason: "ปรับปรุงห้อง 101" });
    const [log] = await auditRows("asset.move");
    expect(log.details).toEqual({ from: "101", to: "102", reason: "ปรับปรุงห้อง 101" });

    // หน้าประวัติของครุภัณฑ์แสดงรายการนี้
    const detail = await getAssetDetail(f.A, f.laptop.id);
    const text = describeEvent(detail.history[0], f.A.id);
    expect(text.text).toBe("ย้ายจากห้อง 101 มาห้อง 102");
    expect(text.sub).toContain("โดยคุณเค");

    // ต้องมีเหตุผล
    const noReason = await moveRoute(post({ toRoomId: f.r101.id, reason: " ", idempotencyKey: key() }), ctx(f.laptop.id));
    expect(noReason.status).toBe(400);
  });

  it("เปลี่ยนผู้รับผิดชอบ: บันทึก custodian_changed ห้องคงเดิม ผู้ดูแลใหม่เห็นในของฉัน", async () => {
    await loginAs(K);
    const res = await reassignRoute(post({ toUserId: f.B.id, reason: "คุณเอย้ายงาน", idempotencyKey: key() }), ctx(f.laptop.id));
    expect(res.status).toBe(200);
    expect(await assetRow(f.laptop.id)).toMatchObject({ roomId: f.r101.id, custodianId: f.B.id });
    const [ev] = await events(f.laptop.id, "custodian_changed");
    expect(ev).toMatchObject({ actorId: K.id, fromUserId: f.A.id, toUserId: f.B.id, reason: "คุณเอย้ายงาน", toRoomId: f.r101.id });
    expect((await listMyAssets(f.B)).rows.map((r) => r.code)).toEqual(["L-001"]);
    expect((await listMyAssets(f.A)).rows.map((r) => r.code)).toEqual(["L-002"]);
    const [h] = await getAssetHistory(f.laptop.id);
    expect(describeEvent(h, f.B.id)).toEqual({ text: "เปลี่ยนผู้ดูแลจากคุณเอเป็นคุณ", sub: "โดยคุณเค · เหตุผล: คุณเอย้ายงาน" });
    const [log] = await auditRows("asset.reassign");
    expect(log.details).toEqual({ from: "คุณเอ ทดสอบ (a)", to: "คุณบี ทดสอบ (b)", reason: "คุณเอย้ายงาน" });

    await expectAppError(
      adminReassignAsset(K, f.laptop.id, { toUserId: f.B.id, reason: "x", idempotencyKey: key() }),
      400,
    );
    await getDb().update(users).set({ active: false }).where(eq(users.id, f.C.id));
    await expectAppError(
      adminReassignAsset(K, f.laptop.id, { toUserId: f.C.id, reason: "x", idempotencyKey: key() }),
      400,
    );
  });

  it("ระหว่างมีคำขอส่งต่อที่รอตอบ: ย้าย เปลี่ยนผู้รับผิดชอบ จำหน่าย ไม่ได้ จนกว่าแอดมินยกเลิกคำขอ", async () => {
    const { request } = await pendingTransfer();
    await loginAs(K);
    for (const res of [
      await moveRoute(post({ toRoomId: f.r102.id, reason: "x", idempotencyKey: key() }), ctx(f.laptop.id)),
      await reassignRoute(post({ toUserId: f.C.id, reason: "x", idempotencyKey: key() }), ctx(f.laptop.id)),
      await disposeRoute(post({ reason: "x" }), ctx(f.laptop.id)),
    ]) {
      expect(res.status).toBe(409);
      expect((await res.json()).code).toBe("pending_exists");
    }
    expect(await assetRow(f.laptop.id)).toMatchObject({ roomId: f.r101.id, custodianId: f.A.id, disposedAt: null });

    const cancel = await cancelRoute(post(), ctx(f.laptop.id));
    expect(cancel.status).toBe(200);
    const [req] = await getDb().select().from(transferRequests).where(eq(transferRequests.id, request.id));
    expect(req.status).toBe("cancelled");
    const [ev] = await events(f.laptop.id, "transfer_cancelled");
    expect(ev).toMatchObject({ actorId: K.id, requestId: request.id });
    expect((await cancelRoute(post(), ctx(f.laptop.id))).status).toBe(409);

    await adminReassignAsset(K, f.laptop.id, { toUserId: f.C.id, reason: "x", idempotencyKey: key() });
    expect((await assetRow(f.laptop.id)).custodianId).toBe(f.C.id);
  });
});

/* ---------------------------------------------------------------- */

describe("จำหน่ายออก", () => {
  it("ไม่แสดงในรายการปกติ ย้าย/ส่งต่อ/ทบทวนไม่ได้ แต่หน้ารายละเอียดและประวัติยังอยู่", async () => {
    await loginAs(K);
    const res = await disposeRoute(post({ reason: "ชำรุดซ่อมไม่คุ้ม" }), ctx(f.laptop.id));
    expect(res.status).toBe(200);
    const a = await assetRow(f.laptop.id);
    expect(a.disposedAt).toBeInstanceOf(Date);
    expect(a).toMatchObject({ disposedReason: "ชำรุดซ่อมไม่คุ้ม", disposedBy: K.id, roomId: f.r101.id, custodianId: f.A.id });

    // รายการปกติ
    expect((await listVisibleAssets(f.A)).rows.map((r) => r.code)).toEqual(["L-002"]);
    expect((await listVisibleAssets(K)).total).toBe(2);
    expect((await listMyAssets(f.A)).rows.map((r) => r.code)).toEqual(["L-002"]);
    const home = await getHomeSummary(f.A);
    expect(home.total).toBe(1);
    expect(home.todo.map((r) => r.code)).toEqual(["L-002"]);
    expect((await listRoomsForUser(f.A)).find((r) => r.code === "101")?.n).toBe(1);
    // รายการแอดมิน: ค่าเริ่มต้นไม่รวม, ตัวกรอง "จำหน่ายแล้ว" เห็น
    expect((await listAssetsForAdmin(K)).rows.map((r) => r.code)).toEqual(["L-002", "M-001"]);
    expect((await listAssetsForAdmin(K, { status: "disposed" })).rows.map((r) => r.code)).toEqual(["L-001"]);
    expect((await listAssetsForAdmin(K, { status: "all" })).total).toBe(3);

    // รายละเอียดและประวัติยังเปิดได้
    const d = await getAssetDetail(f.A, f.laptop.id);
    expect(d.asset.disposedAt).toBeInstanceOf(Date);
    expect(d.canManage).toBe(false);
    expect(d.disposedBy?.fullName).toBe("คุณเค แอดมิน");
    expect(describeEvent(d.history[0], f.A.id)).toEqual({ text: "จำหน่ายออกแล้ว", sub: "โดยคุณเค · เหตุผล: ชำรุดซ่อมไม่คุ้ม" });

    // ทำรายการต่อไม่ได้
    await expectAppError(moveRoom(f.A, { assetId: f.laptop.id, toRoomId: f.r102.id, reason: "x", idempotencyKey: key() }), 409, "disposed");
    await expectAppError(
      createTransfer(f.A, { assetId: f.laptop.id, toUserId: f.B.id, reason: "x", idempotencyKey: key() }),
      409,
      "disposed",
    );
    await expectAppError(saveReview(f.A, { assetId: f.laptop.id, result: "ok" }), 409, "disposed");
    await expectAppError(adminMoveAsset(K, f.laptop.id, { toRoomId: f.r102.id, reason: "x", idempotencyKey: key() }), 409, "disposed");
    await expectAppError(adminReassignAsset(K, f.laptop.id, { toUserId: f.B.id, reason: "x", idempotencyKey: key() }), 409, "disposed");
    await expectAppError(updateAsset(K, f.laptop.id, { code: "L-001", name: "x", typeKey: "laptop" }), 409, "disposed");

    // จำหน่ายซ้ำคืนผลเดิม ไม่บันทึกซ้ำ
    const again = await disposeAsset(K, f.laptop.id, { reason: "ซ้ำ" });
    expect(again.alreadyDone).toBe(true);
    expect(await events(f.laptop.id, "disposed")).toHaveLength(1);
    expect(await auditRows("asset.dispose")).toHaveLength(1);
    expect((await assetRow(f.laptop.id)).disposedReason).toBe("ชำรุดซ่อมไม่คุ้ม");

    // ต้องมีเหตุผล
    expect((await disposeRoute(post({ reason: "" }), ctx(f.laptop2.id))).status).toBe(400);
  });
});

/* ---------------------------------------------------------------- */

describe("นำเข้าจาก CSV", () => {
  it("อ่าน CSV: เครื่องหมายคำพูด จุลภาคในช่อง BOM CRLF และบรรทัดว่าง", () => {
    const rows = parseCsv('\uFEFFa,b\r\n"x, y","say ""hi"""\r\n\r\n"multi\nline",z\n');
    expect(rows).toEqual([
      { line: 1, cells: ["a", "b"] },
      { line: 2, cells: ["x, y", 'say "hi"'] },
      { line: 4, cells: ["multi\nline", "z"] },
    ]);
  });

  const header = "code,name,type,room,department,custodian";

  it("ตรวจก่อนบันทึก: แสดงข้อผิดพลาดรายแถวเป็นภาษาไทย และไม่บันทึกอะไร", async () => {
    await createRoom(K, { code: "101", departmentId: f.M.departmentId }); // ห้อง 101 มีทั้งสองสาขา
    await setRoomActive(K, f.r102.id, { active: false });
    await getDb().update(users).set({ active: false }).where(eq(users.id, f.C.id));
    const csv = [
      header,
      "N-1,โน้ตบุ๊ก 1,laptop,101,CS,a", // ถูก
      "N-1,โน้ตบุ๊ก ซ้ำ,laptop,101,CS,a", // เลขซ้ำในไฟล์
      "L-001,มีแล้ว,laptop,101,CS,a", // เลขมีในระบบ
      "N-2,x,printer,101,CS,a", // ไม่มีประเภท
      "N-3,x,laptop,102,CS,a", // ห้องปิด
      "N-4,x,laptop,101,,a", // ห้องซ้ำหลายสาขา
      "N-5,x,laptop,101,CS,c", // ผู้ใช้ปิด
      "N-6,,laptop,999,CS,nobody", // ไม่มีชื่อ ไม่มีห้อง ไม่มีผู้ใช้
    ].join("\n");
    await loginAs(K);
    const res = await importRoute(post({ csv }));
    expect(res.status).toBe(200);
    const r = await res.json();
    expect(r).toMatchObject({ committed: false, total: 8, errorCount: 7 });
    const errs = Object.fromEntries(r.rows.map((x: { line: number; errors: string[] }) => [x.line, x.errors]));
    expect(errs[2]).toEqual([]);
    expect(errs[3]).toEqual(["เลขครุภัณฑ์ซ้ำกับบรรทัด 2"]);
    expect(errs[4]).toEqual(["เลขครุภัณฑ์นี้มีในระบบแล้ว"]);
    expect(errs[5]).toEqual(["ไม่พบประเภท “printer”"]);
    expect(errs[6]).toEqual(["ห้อง 102 ปิดการใช้งานแล้ว"]);
    expect(errs[7]).toEqual(["ห้อง 101 มีในหลายสาขา ระบุสาขาในคอลัมน์ department"]);
    expect(errs[8]).toEqual(["ผู้ใช้ c ถูกปิดการใช้งานแล้ว"]);
    expect(errs[9]).toEqual(["กรอกชื่อครุภัณฑ์", "ไม่พบห้อง 999 ในCS", "ไม่พบผู้ใช้ nobody"]);

    // ยืนยันทั้งที่มีแถวผิด: ไม่บันทึกแม้แต่แถวที่ถูก (all-or-nothing)
    const commit = await importAssets(K, { csv, commit: true });
    expect(commit.committed).toBe(false);
    expect(await getDb().select().from(assets)).toHaveLength(3);
    expect(await auditRows("asset.import")).toHaveLength(0);
  });

  it("หัวตารางไม่ครบได้ 400", async () => {
    await expectAppError(importAssets(K, { csv: "code,name\nX,y" }), 400);
    await expectAppError(importAssets(K, { csv: header }), 400);
  });

  it("ยืนยันเมื่อทุกแถวถูกต้อง: บันทึกทั้งหมดใน transaction เดียว พร้อมประวัติ created และบันทึกแอดมิน 1 รายการ", async () => {
    const csv = [
      "custodian,code,name,type,room", // สลับลำดับคอลัมน์ได้ ไม่ใส่ department ได้
      'b,N-10,"โน้ตบุ๊ก, รุ่นใหม่",laptop,102',
      "B,N-11,เก้าอี้,เก้าอี้,101", // ประเภทใส่ชื่อภาษาไทยได้ ชื่อผู้ใช้ไม่สนตัวพิมพ์
    ].join("\r\n");
    await loginAs(K);
    const preview = await importAssets(K, { csv });
    expect(preview).toMatchObject({ committed: false, errorCount: 0, total: 2, created: 0 });
    expect(await getDb().select().from(assets)).toHaveLength(3);

    const res = await importRoute(post({ csv, commit: true }));
    const r = await res.json();
    expect(r).toMatchObject({ committed: true, created: 2 });
    const mine = (await listMyAssets(f.B)).rows;
    expect(mine.map((x) => [x.code, x.name, x.type, x.roomCode])).toEqual([
      ["N-11", "เก้าอี้", "chair", "101"],
      ["N-10", "โน้ตบุ๊ก, รุ่นใหม่", "laptop", "102"],
    ]);
    for (const a of mine) {
      const [ev] = await events(a.id);
      expect(ev).toMatchObject({ kind: "created", actorId: K.id, toUserId: f.B.id, reason: "นำเข้าจากไฟล์ CSV" });
    }
    const logs = await auditRows("asset.import");
    expect(logs).toHaveLength(1);
    expect(logs[0].details).toMatchObject({ count: 2, codes: ["N-10", "N-11"] });

    // นำเข้าไฟล์เดิมซ้ำ: ทุกแถวซ้ำ ไม่บันทึก
    const again = await importAssets(K, { csv, commit: true });
    expect(again).toMatchObject({ committed: false, errorCount: 2 });
  });

  it("ดาวน์โหลดแม่แบบ CSV ได้เฉพาะแอดมิน", async () => {
    await loginAs(K);
    const res = await templateRoute();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    const bytes = new Uint8Array(await res.arrayBuffer());
    // มี BOM ให้ Excel เปิดภาษาไทยถูก
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes.slice(3))).toBe(`${header}\r\n`);
  });
});
