// ดึงบทพูดจาก notes ใน public/slides/index.html มาเขียนเป็น docs/slides/SCRIPT.md
//   node scripts/slides-script.mjs
// เก็บเฉพาะคำที่พูดออกเสียง บอกแค่ว่าหน้าไหน ไม่เอาคำกำกับ เวลา หรือรายละเอียดสำหรับคนพูด
// คำกำกับใน notes ต้องอยู่ในวงเล็บเหลี่ยม [ ] หรือขึ้นต้นบรรทัดด้วยคำใน NOTE_LINE
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(path.join(root, "public/slides/index.html"), "utf8");
const deck = JSON.parse(html.match(/<script id="deck-data"[^>]*>([\s\S]*?)<\/script>/)[1]);

const NOTE_LINE = /^(\[กดถัดไป|\(|รายละเอียดที่ย้ายออกจากสไลด์|ถ้าอาจารย์ถาม|ข้อมูลนี้มาจาก|ตัวเลขเป้าหมายทั้ง|ตัวชี้วัดครบ|สำรองมี|เครื่องเดียวกันนี้|กดถัดไป)/;

const speech = (notes = "") =>
  notes
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !NOTE_LINE.test(l))
    .map((l) =>
      l
        .replace(/\[[^\]]*\]/g, "") // คำกำกับและจังหวะคลิก
        .replace(/^ส่งต่อ(คน \d+)?:\s*/, "") // ประโยคส่งต่อให้คนถัดไป เก็บแค่คำที่พูด
        .replace(/\s*\((?:[A-Z]{2,3}-\d+[^)]*)\)/g, "") // รหัสอ้างอิงอย่าง (BP-1) (UC-05)
        .replace(/\s{2,}/g, " ")
        .trim(),
    )
    .filter(Boolean);

const out = ["# บทพูดนำเสนอปลายภาค CS263 กลุ่ม 5", "", "<!-- สร้างจาก public/slides/index.html ด้วย node scripts/slides-script.mjs แก้บทพูดในสไลด์แล้วรันใหม่ -->", ""];
for (const s of deck.slides) {
  if (s.kind === "backup") continue;
  const lines = speech(s.notes);
  if (!lines.length) continue;
  out.push(`## หน้า ${s.no} ${s.title}`, "", lines.join("\n\n"), "");
}

const file = path.join(root, "docs/slides/SCRIPT.md");
writeFileSync(file, out.join("\n").trimEnd() + "\n");
console.log(path.relative(root, file));
