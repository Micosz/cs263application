import { eq, notInArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  assetEvents,
  assetTypes,
  assets,
  departments,
  reviewRounds,
  rooms,
  users,
  type User,
} from "@/db/schema";
import { Errors } from "@/lib/errors";
import { writeLinkCode } from "./account";
import { avatarFor } from "./admin";
import { logAdminAction } from "./audit";
import { assertAdmin } from "./permissions";

/**
 * ข้อมูลเดโมสำหรับนำเสนอ: ชั้น 1 ห้องส่วนกลาง ชั้น 2 ห้องพักอาจารย์ ผู้ใช้ user1-user8 แต่ละคนดูแลห้องของตัวเอง
 * ถือครุภัณฑ์คนละ 6-10 ชิ้น บางคนดูแลห้องประชุม/ห้องปฏิบัติการด้วย user1 เป็นผู้ดูแลระบบ
 * ชื่อบุคคลเป็นชื่อสมมติ (ผู้ใช้ที่เข้าใช้ผ่าน LINE จะเปลี่ยนชื่อที่แสดงเป็นชื่อ LINE เอง)
 */
export const DEMO_DEPARTMENT = "สาขาวิชาวิทยาการคอมพิวเตอร์";
export const DEMO_ADMIN = "user1";

const TYPES = [
  { key: "desktop", label: "คอมพิวเตอร์", sort: 1, prefix: "7440-002", model: "คอมพิวเตอร์ Lenovo ThinkCentre M70s" },
  { key: "monitor", label: "จอภาพ", sort: 2, prefix: "7440-005", model: "จอภาพ Dell P2422H" },
  { key: "laptop", label: "โน้ตบุ๊ก", sort: 3, prefix: "7440-001", model: "โน้ตบุ๊ก Dell Latitude 5440" },
  { key: "printer", label: "เครื่องพิมพ์", sort: 4, prefix: "7430-003", model: "เครื่องพิมพ์ HP LaserJet M211" },
  { key: "ups", label: "เครื่องสำรองไฟ", sort: 5, prefix: "6130-007", model: "เครื่องสำรองไฟ APC 1000VA" },
  { key: "projector", label: "โปรเจกเตอร์", sort: 6, prefix: "6730-004", model: "โปรเจกเตอร์ Epson EB-X51" },
  { key: "desk", label: "โต๊ะทำงาน", sort: 7, prefix: "7110-001", model: "โต๊ะทำงานเหล็ก 4 ฟุต" },
  { key: "chair", label: "เก้าอี้", sort: 8, prefix: "7110-006", model: "เก้าอี้สำนักงาน" },
  { key: "cabinet", label: "ตู้เอกสาร", sort: 9, prefix: "7110-002", model: "ตู้เอกสารเหล็ก 2 บาน" },
] as const;
type TypeKey = (typeof TYPES)[number]["key"];

/** ชั้น 1 เป็นห้องส่วนกลาง ห้องพักอาจารย์อยู่ชั้น 2 ทั้งหมด */
const ROOMS = [
  { code: "101", name: "ห้องธุรการ" },
  { code: "102", name: "ห้องประชุม" },
  { code: "103", name: "ห้องปฏิบัติการคอมพิวเตอร์" },
  { code: "201", name: "ห้องพักอาจารย์" },
  { code: "202", name: "ห้องพักอาจารย์" },
  { code: "203", name: "ห้องพักอาจารย์" },
  { code: "204", name: "ห้องพักอาจารย์" },
  { code: "205", name: "ห้องพักอาจารย์" },
  { code: "206", name: "ห้องพักอาจารย์" },
  { code: "207", name: "ห้องพักอาจารย์" },
] as const;
type RoomCode = (typeof ROOMS)[number]["code"];

type Holding = { room: RoomCode; items: Partial<Record<TypeKey, number>> };
/** ผู้ใช้แต่ละคน: ตำแหน่ง และของที่ถือในแต่ละห้อง */
const PEOPLE: { position: string; holdings: Holding[] }[] = [
  { position: "หัวหน้างานธุรการ", holdings: [{ room: "101", items: { desk: 2, chair: 3, desktop: 1, monitor: 1, printer: 1, cabinet: 1 } }] },
  { position: "อาจารย์", holdings: [{ room: "201", items: { desk: 2, chair: 2, desktop: 1, monitor: 2, ups: 1 } }] },
  { position: "อาจารย์", holdings: [{ room: "202", items: { desk: 2, chair: 2, laptop: 1, monitor: 1, printer: 1, cabinet: 1 } }] },
  {
    position: "อาจารย์",
    holdings: [
      { room: "203", items: { desk: 2, chair: 2, desktop: 1, monitor: 1 } },
      { room: "102", items: { projector: 1, desk: 1, chair: 1 } },
    ],
  },
  { position: "อาจารย์", holdings: [{ room: "204", items: { desk: 2, chair: 2, desktop: 2, monitor: 2, printer: 1, ups: 1 } }] },
  { position: "อาจารย์", holdings: [{ room: "205", items: { desk: 1, chair: 2, laptop: 1, monitor: 1, cabinet: 1, printer: 1 } }] },
  { position: "อาจารย์", holdings: [{ room: "206", items: { desk: 2, chair: 2, desktop: 1, monitor: 1, laptop: 1, ups: 1, cabinet: 1 } }] },
  {
    position: "นักวิชาการคอมพิวเตอร์",
    holdings: [
      { room: "207", items: { desk: 2, chair: 2, desktop: 1, monitor: 1 } },
      { room: "103", items: { desktop: 2, projector: 1, ups: 1 } },
    ],
  },
];
export const DEMO_USERNAMES = PEOPLE.map((_, i) => `user${i + 1}`);

const YEARS = ["64", "65", "66", "67", "68"];
const ITEM_DATE = new Date("2026-01-10T09:00:00+07:00");

export const demoResetEnabled = () => (process.env.DEMO_RESET ?? "on").toLowerCase() !== "off";

/**
 * รีเซ็ตเป็นข้อมูลเดโมตั้งต้น ใน transaction เดียว
 * - keepUsers (ปุ่มในหน้าแอดมิน): ล้างครุภัณฑ์ ประวัติ คำขอ รอบทบทวน แจ้งเตือน ห้อง ประเภท และบันทึกแอดมิน
 *   ลบผู้ใช้ที่ไม่ใช่ user1-user8 แต่ user1-user8 ยังผูก LINE และชื่อเดิม (ไม่ต้องเข้าใหม่)
 * - ไม่ keepUsers (npm run demo-reset -- --all): ล้างทุกตารางรวมผู้ใช้ แล้วสร้าง user1-user8 ใหม่ ยังไม่ผูก LINE
 * แล้วใส่ห้อง ประเภท ครุภัณฑ์ (พร้อมประวัติ "created") และรอบทบทวนที่เปิดอยู่ตอนนี้
 */
export async function resetDemoData(opts: { keepUsers: boolean; actor?: User | null }) {
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('demo_reset'))`);
    if (opts.keepUsers) {
      await tx.execute(sql`TRUNCATE admin_audit_log, notifications, asset_events, reviews, review_rounds,
        transfer_requests, assets, asset_types, rooms RESTART IDENTITY CASCADE`);
      await tx.delete(users).where(notInArray(users.username, DEMO_USERNAMES));
    } else {
      await tx.execute(sql`TRUNCATE admin_audit_log, notifications, sessions, asset_events, reviews, review_rounds,
        transfer_requests, assets, asset_types, rooms, users, departments RESTART IDENTITY CASCADE`);
    }

    let [dept] = await tx.select().from(departments).where(eq(departments.name, DEMO_DEPARTMENT));
    if (!dept) [dept] = await tx.insert(departments).values({ name: DEMO_DEPARTMENT }).returning();
    await tx.delete(departments).where(sql`${departments.id} <> ${dept.id}`);

    const U: Record<string, string> = {};
    for (const [i, p] of PEOPLE.entries()) {
      const username = DEMO_USERNAMES[i];
      const role = username === DEMO_ADMIN ? ("admin" as const) : ("staff" as const);
      const [existing] = await tx.select().from(users).where(eq(users.username, username));
      if (existing) {
        await tx
          .update(users)
          .set({ role, position: p.position, departmentId: dept.id, active: true })
          .where(eq(users.id, existing.id));
        U[username] = existing.id;
      } else {
        const [bg, fg] = avatarFor(username);
        const [u] = await tx
          .insert(users)
          .values({
            username,
            fullName: `ผู้ใช้ ${i + 1}`,
            position: p.position,
            departmentId: dept.id,
            role,
            avatarBg: bg,
            avatarFg: fg,
          })
          .returning();
        U[username] = u.id;
      }
    }

    await tx.insert(assetTypes).values(TYPES.map(({ key, label, sort }) => ({ key, label, sort })));
    const roomRows = await tx
      .insert(rooms)
      .values(ROOMS.map((r) => ({ ...r, departmentId: dept.id })))
      .returning();
    const R = Object.fromEntries(roomRows.map((r) => [r.code, r.id])) as Record<RoomCode, number>;

    const running: Partial<Record<TypeKey, number>> = {};
    const rows: (typeof assets.$inferInsert)[] = [];
    for (const [i, p] of PEOPLE.entries()) {
      for (const h of p.holdings) {
        for (const t of TYPES) {
          for (let k = 0; k < (h.items[t.key] ?? 0); k++) {
            const n = (running[t.key] = (running[t.key] ?? 0) + 1);
            const year = YEARS[(n + i) % YEARS.length];
            rows.push({
              code: `${t.prefix}-${String(100 + n).padStart(4, "0")}/${year}`,
              name: t.model,
              typeKey: t.key,
              roomId: R[h.room],
              custodianId: U[DEMO_USERNAMES[i]],
              createdAt: ITEM_DATE,
            });
          }
        }
      }
    }
    const made = await tx.insert(assets).values(rows).returning();
    await tx.insert(assetEvents).values(
      made.map((a) => ({
        assetId: a.id,
        kind: "created" as const,
        actorId: U[DEMO_ADMIN],
        toRoomId: a.roomId,
        toUserId: a.custodianId,
        createdAt: ITEM_DATE,
      })),
    );

    // รอบทบทวนที่เปิดอยู่เสมอหลังรีเซ็ต (เริ่มเมื่อวาน ยาว 30 วัน) ไว้ลองทบทวน
    const day = 86400_000;
    const start = new Date(Math.floor(Date.now() / day) * day - day);
    await tx.insert(reviewRounds).values({ name: "รอบทบทวนเดโม", startsAt: start, endsAt: new Date(start.getTime() + 31 * day) });

    await logAdminAction(tx, opts.actor ?? null, "demo.reset", { type: "system", id: "demo", label: "ข้อมูลเดโม" }, {
      keepUsers: opts.keepUsers,
      users: DEMO_USERNAMES.length,
      assets: made.length,
      rooms: roomRows.length,
    });

    let adminCode: string | null = null;
    if (!opts.keepUsers) adminCode = (await writeLinkCode(tx, U[DEMO_ADMIN])).code;
    return { users: DEMO_USERNAMES.length, assets: made.length, rooms: roomRows.length, adminCode };
  });
}

/** ปุ่มรีเซ็ตในหน้าแอดมิน (ต้องพิมพ์คำยืนยัน) */
export async function resetDemoByAdmin(admin: User, raw: unknown) {
  assertAdmin(admin);
  if (!demoResetEnabled()) throw Errors.forbidden("ปิดการรีเซ็ตข้อมูลเดโมไว้ (DEMO_RESET=off)");
  const confirm = (raw as { confirm?: unknown } | null)?.confirm;
  if (confirm !== "รีเซ็ต") throw Errors.invalid("พิมพ์คำว่า รีเซ็ต เพื่อยืนยัน");
  if (!DEMO_USERNAMES.includes(admin.username)) {
    throw Errors.forbidden(`รีเซ็ตได้จากบัญชี ${DEMO_USERNAMES.join(", ")} เท่านั้น (บัญชีอื่นจะถูกลบตอนรีเซ็ต)`);
  }
  const r = await resetDemoData({ keepUsers: true, actor: admin });
  return { users: r.users, assets: r.assets, rooms: r.rooms };
}
