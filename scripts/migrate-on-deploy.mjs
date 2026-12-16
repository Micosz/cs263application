// รัน migration ใน drizzle/ กับฐานข้อมูลจริงก่อน `next build` บน Vercel
// - ทำเฉพาะ production deploy (VERCEL_ENV=production) เพราะ preview ใช้ฐานข้อมูลชุดเดียวกัน
//   และไม่ควรเอา migration ของ branch ที่ยังไม่ merge ไปใส่ฐานข้อมูลจริง
// - ใช้ตาราง drizzle.__drizzle_migrations เดียวกับ `npm run db:migrate` จึงรันเฉพาะไฟล์ที่ยังไม่เคยรัน
// - ถ้า migration ล้มเหลว build จะล้ม และ Vercel จะคงเวอร์ชันเดิมไว้ (ไม่ deploy โค้ดที่ตารางไม่ตรง)
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const force = process.argv.includes("--force");
if (process.env.VERCEL_ENV !== "production" && !force) {
  console.log(`[migrate] ข้าม (VERCEL_ENV=${process.env.VERCEL_ENV ?? "ไม่ได้ตั้ง"})`);
  process.exit(0);
}

// migration ต้องใช้ connection แบบ unpooled (Neon บน Vercel เติม DATABASE_URL_UNPOOLED ให้)
const url =
  process.env.DATABASE_URL_UNPOOLED ??
  process.env.POSTGRES_URL_NON_POOLING ??
  process.env.DATABASE_URL;
if (!url) {
  console.error("[migrate] ไม่พบ DATABASE_URL_UNPOOLED หรือ DATABASE_URL");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  console.log("[migrate] ฐานข้อมูลเป็นเวอร์ชันล่าสุดแล้ว");
} finally {
  await client.end();
}
