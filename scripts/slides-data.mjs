// ดึงหรือใส่ข้อมูลสไลด์ (JSON ใน <script id="deck-data">) ของ public/slides/index.html
//   node scripts/slides-data.mjs extract [deck.json]   เขียนข้อมูลสไลด์ออกมาเป็นไฟล์ JSON ที่อ่านง่าย
//   node scripts/slides-data.mjs inject  [deck.json]   ใส่ไฟล์ JSON ที่แก้แล้วกลับเข้า index.html
// รูปอยู่ใน <script id="deck-assets"> แยกต่างหาก สคริปต์นี้ไม่แตะรูป
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const deck = path.join(root, "public/slides/index.html");
const [cmd, file = "deck.json"] = process.argv.slice(2);
const html = readFileSync(deck, "utf8");
const re = /(<script id="deck-data" type="application\/json">)([\s\S]*?)(<\/script>)/;
const m = html.match(re);
if (!m) throw new Error("ไม่พบ deck-data ใน index.html");

if (cmd === "extract") {
  writeFileSync(file, JSON.stringify(JSON.parse(m[2]), null, 1) + "\n");
  console.log("เขียน", file);
} else if (cmd === "inject") {
  const data = JSON.parse(readFileSync(file, "utf8"));
  const json = "\n" + JSON.stringify(data, null, 1).replace(/</g, "\\u003c") + "\n";
  writeFileSync(deck, html.replace(re, (_, a, _b, c) => a + json + c));
  console.log("อัปเดต", path.relative(root, deck));
} else {
  console.log("ใช้: node scripts/slides-data.mjs extract|inject [deck.json]");
}
