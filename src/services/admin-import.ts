import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DbOrTx } from "@/db";
import { assetEvents, assets, assetTypes, departments, rooms, users, type User } from "@/db/schema";
import { toCsvRow, parseCsv } from "@/lib/csv";
import { Errors, isUniqueViolation } from "@/lib/errors";
import { assetCodeSchema, assetCodeTaken, assetNameSchema } from "./admin-assets";
import { logAdminAction } from "./audit";
import { assertAdmin } from "./permissions";

/*
 * นำเข้ารายการครุภัณฑ์จากไฟล์ CSV (เฉพาะผู้ดูแลระบบ)
 * 1) ตรวจทุกแถวแล้วแสดงตัวอย่างพร้อมข้อผิดพลาดรายแถว (ยังไม่บันทึก)
 * 2) ยืนยัน: ตรวจซ้ำทั้งไฟล์ใน transaction เดียว ถ้ามีแถวผิดแม้แถวเดียวจะไม่บันทึกเลย (all-or-nothing)
 *    บันทึกประวัติ "created" ทุกชิ้น และบันทึกแอดมิน 1 รายการ
 */

export const IMPORT_COLUMNS = ["code", "name", "type", "room", "department", "custodian"] as const;
type Column = (typeof IMPORT_COLUMNS)[number];

export const IMPORT_COLUMN_LABELS: Record<Column, string> = {
  code: "เลขครุภัณฑ์",
  name: "ชื่อครุภัณฑ์",
  type: "รหัสประเภท",
  room: "เลขห้อง",
  department: "สาขา",
  custodian: "ชื่อผู้ใช้ TU ของผู้รับผิดชอบ",
};

/** หัวตารางที่รับได้ (อังกฤษตามแม่แบบ หรือภาษาไทย) */
const HEADER_ALIASES: Record<string, Column> = {
  code: "code",
  เลขครุภัณฑ์: "code",
  name: "name",
  ชื่อ: "name",
  ชื่อครุภัณฑ์: "name",
  type: "type",
  ประเภท: "type",
  room: "room",
  ห้อง: "room",
  เลขห้อง: "room",
  department: "department",
  สาขา: "department",
  custodian: "custodian",
  username: "custodian",
  ผู้รับผิดชอบ: "custodian",
};

export const MAX_IMPORT_ROWS = 1000;
const MAX_CSV_CHARS = 1_000_000;

export const importInput = z.object({
  csv: z
    .string({ error: "วางข้อความ CSV หรือเลือกไฟล์ก่อน" })
    .min(1, "วางข้อความ CSV หรือเลือกไฟล์ก่อน")
    .max(MAX_CSV_CHARS, "ไฟล์ใหญ่เกินไป แบ่งเป็นหลายไฟล์ (ไม่เกิน 1,000 แถวต่อครั้ง)"),
  commit: z.boolean().default(false),
});

/** แม่แบบ CSV (หัวตารางอย่างเดียว) ใส่ BOM ให้ Excel เปิดภาษาไทยได้ถูก */
export const importTemplateCsv = () => `\uFEFF${toCsvRow([...IMPORT_COLUMNS])}\r\n`;

export type ImportPreviewRow = {
  line: number;
  code: string;
  name: string;
  type: string;
  typeLabel: string | null;
  room: string;
  department: string;
  departmentName: string | null;
  custodian: string;
  custodianName: string | null;
  errors: string[];
};

type Resolved = { code: string; name: string; typeKey: string; roomId: number; custodianId: string };

function readRows(csv: string) {
  const all = parseCsv(csv);
  if (!all.length) throw Errors.invalid("ไม่พบข้อมูลในไฟล์");
  const [head, ...body] = all;
  const index = new Map<Column, number>();
  head.cells.forEach((h, i) => {
    const col = HEADER_ALIASES[h.trim().toLowerCase()];
    if (col && !index.has(col)) index.set(col, i);
  });
  const missing = IMPORT_COLUMNS.filter((c) => c !== "department" && !index.has(c));
  if (missing.length) {
    throw Errors.invalid(
      `แถวแรกต้องเป็นหัวตาราง ${IMPORT_COLUMNS.join(",")} (ไม่พบ ${missing.join(", ")}) ดาวน์โหลดแม่แบบเพื่อดูรูปแบบ`,
    );
  }
  if (!body.length) throw Errors.invalid("มีแต่หัวตาราง ยังไม่มีรายการครุภัณฑ์");
  if (body.length > MAX_IMPORT_ROWS) {
    throw Errors.invalid(`นำเข้าได้ครั้งละไม่เกิน ${MAX_IMPORT_ROWS.toLocaleString("th-TH")} แถว แบ่งเป็นหลายไฟล์`);
  }
  const get = (cells: string[], c: Column) => {
    const i = index.get(c);
    return i === undefined ? "" : (cells[i] ?? "").trim();
  };
  return body.map((r) => ({
    line: r.line,
    code: get(r.cells, "code"),
    name: get(r.cells, "name"),
    type: get(r.cells, "type"),
    room: get(r.cells, "room"),
    department: get(r.cells, "department"),
    custodian: get(r.cells, "custodian").toLowerCase(),
  }));
}

/**
 * ตรวจทุกแถวกับข้อมูลในฐานข้อมูล (อ่านทีละตาราง ไม่ query ต่อแถว)
 * lock = true ใช้ตอนบันทึก: ล็อกห้อง/ผู้ใช้/ประเภทที่อ้างถึงแบบ share กันถูกปิดหรือลบระหว่างบันทึก
 */
async function validate(tx: DbOrTx, csv: string, lock: boolean) {
  const input = readRows(csv);
  const codes = [...new Set(input.map((r) => r.code).filter(Boolean))];
  const usernames = [...new Set(input.map((r) => r.custodian).filter(Boolean))];

  const typeQ = tx.select().from(assetTypes);
  const roomQ = tx
    .select({ id: rooms.id, code: rooms.code, active: rooms.active, departmentId: rooms.departmentId })
    .from(rooms);
  const userQ = tx
    .select({ id: users.id, username: users.username, fullName: users.fullName, active: users.active })
    .from(users)
    .where(usernames.length ? inArray(users.username, usernames) : eq(users.username, ""));
  // ทำทีละคำสั่ง: ใน transaction เดียวกัน (connection เดียว) ยิงพร้อมกันไม่ได้
  const typeRows = await (lock ? typeQ.for("share") : typeQ);
  const roomRows = await (lock ? roomQ.for("share") : roomQ);
  const userRows = await (lock ? userQ.for("share") : userQ);
  const deptRows = await tx.select().from(departments);
  const existing = codes.length
    ? await tx.select({ code: assets.code }).from(assets).where(inArray(assets.code, codes))
    : [];

  const typeByKey = new Map(typeRows.map((t) => [t.key, t]));
  const typeByLabel = new Map(typeRows.map((t) => [t.label.trim(), t]));
  const userByName = new Map(userRows.map((u) => [u.username, u]));
  const deptById = new Map(deptRows.map((d) => [d.id, d]));
  const deptByName = new Map(deptRows.map((d) => [d.name.trim().toLowerCase(), d]));
  const existingCodes = new Set(existing.map((e) => e.code));
  const seen = new Map<string, number>();

  const rows: ImportPreviewRow[] = [];
  const resolved: Resolved[] = [];
  for (const r of input) {
    const errors: string[] = [];
    const code = assetCodeSchema.safeParse(r.code);
    if (!code.success) errors.push(code.error.issues[0].message);
    else if (existingCodes.has(code.data)) errors.push("เลขครุภัณฑ์นี้มีในระบบแล้ว");
    else if (seen.has(code.data)) errors.push(`เลขครุภัณฑ์ซ้ำกับบรรทัด ${seen.get(code.data)}`);
    if (code.success && !seen.has(code.data)) seen.set(code.data, r.line);

    const name = assetNameSchema.safeParse(r.name);
    if (!name.success) errors.push(name.error.issues[0].message);

    const type = typeByKey.get(r.type.toLowerCase()) ?? typeByLabel.get(r.type);
    if (!r.type) errors.push("กรอกรหัสประเภท");
    else if (!type) errors.push(`ไม่พบประเภท “${r.type}”`);

    let dept: (typeof deptRows)[number] | undefined;
    if (r.department) {
      dept = deptByName.get(r.department.toLowerCase()) ?? (/^\d+$/.test(r.department) ? deptById.get(Number(r.department)) : undefined);
      if (!dept) errors.push(`ไม่พบสาขา “${r.department}”`);
    }
    let room: (typeof roomRows)[number] | undefined;
    if (!r.room) errors.push("กรอกเลขห้อง");
    else if (!r.department || dept) {
      const matches = roomRows.filter((x) => x.code === r.room && (!dept || x.departmentId === dept.id));
      if (!matches.length) errors.push(`ไม่พบห้อง ${r.room}${dept ? ` ใน${dept.name}` : ""}`);
      else if (matches.length > 1) errors.push(`ห้อง ${r.room} มีในหลายสาขา ระบุสาขาในคอลัมน์ department`);
      else if (!matches[0].active) errors.push(`ห้อง ${r.room} ปิดการใช้งานแล้ว`);
      else room = matches[0];
    }

    const u = userByName.get(r.custodian);
    if (!r.custodian) errors.push("กรอกชื่อผู้ใช้ TU ของผู้รับผิดชอบ");
    else if (!u) errors.push(`ไม่พบผู้ใช้ ${r.custodian}`);
    else if (!u.active) errors.push(`ผู้ใช้ ${r.custodian} ถูกปิดการใช้งานแล้ว`);

    const roomDept = room ? deptById.get(room.departmentId) : dept;
    rows.push({
      line: r.line,
      code: r.code,
      name: r.name,
      type: r.type,
      typeLabel: type?.label ?? null,
      room: r.room,
      department: r.department,
      departmentName: roomDept?.name ?? null,
      custodian: r.custodian,
      custodianName: u?.fullName ?? null,
      errors,
    });
    if (!errors.length && code.success && name.success && type && room && u) {
      resolved.push({ code: code.data, name: name.data, typeKey: type.key, roomId: room.id, custodianId: u.id });
    }
  }
  const errorCount = rows.filter((r) => r.errors.length).length;
  return { rows, resolved, errorCount, total: rows.length };
}

/**
 * commit = false: ตรวจและคืนตัวอย่าง (ไม่บันทึก)
 * commit = true: ตรวจซ้ำใน transaction แล้วบันทึกทั้งหมด ถ้ามีแถวผิดคืน committed=false และไม่บันทึกอะไรเลย
 */
export async function importAssets(admin: User, raw: unknown) {
  assertAdmin(admin);
  const { csv, commit } = importInput.parse(raw);
  if (!commit) {
    const v = await validate(getDb(), csv, false);
    return { committed: false, rows: v.rows, total: v.total, errorCount: v.errorCount, created: 0 };
  }
  try {
    return await getDb().transaction(async (tx) => {
      const v = await validate(tx, csv, true);
      if (v.errorCount) {
        return { committed: false, rows: v.rows, total: v.total, errorCount: v.errorCount, created: 0 };
      }
      const inserted = await tx.insert(assets).values(v.resolved).returning();
      await tx.insert(assetEvents).values(
        inserted.map((a) => ({
          assetId: a.id,
          kind: "created" as const,
          actorId: admin.id,
          toRoomId: a.roomId,
          toUserId: a.custodianId,
          reason: "นำเข้าจากไฟล์ CSV",
        })),
      );
      const codes = inserted.map((a) => a.code);
      await logAdminAction(
        tx,
        admin,
        "asset.import",
        { type: "asset_import", id: "csv", label: `${inserted.length} รายการ` },
        { count: inserted.length, codes: codes.slice(0, 50), more: Math.max(codes.length - 50, 0) },
      );
      return { committed: true, rows: v.rows, total: v.total, errorCount: 0, created: inserted.length };
    });
  } catch (e) {
    // มีคนเพิ่มเลขเดียวกันระหว่างบันทึก
    if (isUniqueViolation(e, "assets_code_unique")) throw assetCodeTaken();
    throw e;
  }
}

export type ImportResult = Awaited<ReturnType<typeof importAssets>>;
