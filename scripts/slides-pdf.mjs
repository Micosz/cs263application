// ส่งออกสไลด์ public/slides/index.html เป็น PDF หน้าละสไลด์ ขนาด 16:9 เปิดทุกขั้นของ build ไว้แล้ว
// ใช้ Playwright Chromium ที่ติดตั้งไว้ในเครื่อง (ไม่ได้อยู่ใน package.json)
//   node scripts/slides-pdf.mjs [ไฟล์ปลายทาง.pdf]
// ถ้าหา playwright ไม่เจอ ให้ตั้ง NODE_PATH ไปที่โฟลเดอร์ node_modules ที่มี playwright
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { statSync } from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  ({ chromium } = require(require.resolve("playwright", { paths: (process.env.NODE_PATH || "").split(path.delimiter).filter(Boolean) })));
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const deck = path.join(root, "public/slides/index.html");
const out = path.resolve(process.argv[2] || path.join(root, "docs/slides/ภาคพิเศษ_5_finalProject_slide.pdf"));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(pathToFileURL(deck).href + "?print");
await page.evaluate(() => window.deckReady);
await page.emulateMedia({ media: "print" });
// นับเฉพาะสไลด์ที่พิมพ์จริง (ฉากเปิดถูกซ่อนในโหมดพิมพ์) แล้วตัดหน้าว่างท้ายไฟล์ทิ้งด้วย pageRanges
const count = await page.evaluate(() => [...document.querySelectorAll("#viewport > .slide")].filter((s) => getComputedStyle(s).display !== "none").length);
await page.pdf({ path: out, width: "1600px", height: "900px", printBackground: true, pageRanges: `1-${count}`, margin: { top: "0", right: "0", bottom: "0", left: "0" } });
await browser.close();
console.log(`${path.relative(root, out)}  ${count} หน้า  ${(statSync(out).size / 1048576).toFixed(2)} MB`);
