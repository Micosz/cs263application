/**
 * ตั้งผู้ดูแลระบบคนแรก (bootstrap) — ใช้เมื่อยังไม่มีใครเข้าหน้า /admin ได้
 *   npm run make-admin -- <ชื่อผู้ใช้ TU>                          ตั้งผู้ใช้ที่มีอยู่แล้วเป็นผู้ดูแลระบบ (และเปิดการใช้งาน)
 *   npm run make-admin -- <ชื่อผู้ใช้ TU> --name "คุณ… …" [--position "…"] [--department "ชื่อสาขา"]
 *                                                                สร้างผู้ใช้ใหม่เป็นผู้ดูแลระบบ
 * --department: ชื่อสาขา (ถ้ายังไม่มีจะสร้างให้) ไม่ใส่ = ใช้สาขาเดียวที่มีอยู่ หรือสร้าง "สาขาวิชาวิทยาการคอมพิวเตอร์" ถ้ายังไม่มีสาขาเลย
 * จากนั้นออกรหัสเชื่อม LINE: npm run link-code -- <ชื่อผู้ใช้ TU>
 */
import "./_env";
import { parseArgs } from "node:util";
import { asc, eq } from "drizzle-orm";
import { closeDb, getDb } from "../src/db";
import { departments, users } from "../src/db/schema";
import { usernameSchema } from "../src/services/admin";
import { logAdminAction, userLabel } from "../src/services/audit";

const DEFAULT_DEPARTMENT = "สาขาวิชาวิทยาการคอมพิวเตอร์";

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      name: { type: "string" },
      position: { type: "string" },
      department: { type: "string" },
    },
  });
  const parsed = usernameSchema.safeParse(positionals[0] ?? "");
  if (!positionals[0] || !parsed.success) {
    console.error(parsed.error?.issues[0]?.message ?? "");
    console.error('ใช้: npm run make-admin -- <ชื่อผู้ใช้ TU> [--name "ชื่อ-นามสกุล"] [--position "ตำแหน่ง"] [--department "ชื่อสาขา"]');
    process.exit(1);
  }
  const username = parsed.data;

  const out = await getDb().transaction(async (tx) => {
    const [existing] = await tx.select().from(users).where(eq(users.username, username)).for("update");
    if (existing) {
      if (existing.role === "admin" && existing.active) {
        return `${userLabel(existing)} เป็นผู้ดูแลระบบอยู่แล้ว ไม่ได้เปลี่ยนอะไร`;
      }
      await tx.update(users).set({ role: "admin", active: true }).where(eq(users.id, existing.id));
      await logAdminAction(tx, null, "user.make_admin", { type: "user", id: existing.id, label: userLabel(existing) }, {
        from: { role: existing.role, active: existing.active },
        to: { role: "admin", active: true },
      });
      return `ตั้ง ${userLabel(existing)} เป็นผู้ดูแลระบบแล้ว (เดิม: ${existing.role}${existing.active ? "" : " ปิดการใช้งาน"})`;
    }

    const fullName = values.name?.trim();
    if (!fullName) {
      throw new Error(`ไม่พบผู้ใช้ ${username} ถ้าต้องการสร้างใหม่ให้ใส่ --name "ชื่อ-นามสกุล"`);
    }
    let dept;
    if (values.department?.trim()) {
      const name = values.department.trim();
      [dept] = await tx.select().from(departments).where(eq(departments.name, name));
      if (!dept) [dept] = await tx.insert(departments).values({ name }).returning();
    } else {
      const all = await tx.select().from(departments).orderBy(asc(departments.id));
      if (all.length > 1) {
        throw new Error(`มีหลายสาขา ระบุ --department เป็นหนึ่งใน: ${all.map((d) => `"${d.name}"`).join(", ")}`);
      }
      dept = all[0] ?? (await tx.insert(departments).values({ name: DEFAULT_DEPARTMENT }).returning())[0];
    }
    const [u] = await tx
      .insert(users)
      .values({
        username,
        fullName,
        position: values.position?.trim() ?? "",
        departmentId: dept.id,
        role: "admin",
      })
      .returning();
    await logAdminAction(tx, null, "user.make_admin", { type: "user", id: u.id, label: userLabel(u) }, {
      created: true,
      departmentId: dept.id,
    });
    return `สร้างผู้ดูแลระบบ ${userLabel(u)} ในสาขา "${dept.name}" แล้ว`;
  });

  console.log(out);
  console.log(`ขั้นต่อไป: ออกรหัสเชื่อม LINE ด้วย npm run link-code -- ${username} แล้วให้เจ้าของบัญชีเข้าสู่ระบบด้วย LINE และกรอกรหัส`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(closeDb);
