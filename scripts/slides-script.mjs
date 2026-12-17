// ดึงบทพูด (notes) จาก public/slides/index.html มาเขียนเป็น docs/slides/SCRIPT.md
//   node scripts/slides-script.mjs
// แก้บทพูดที่ notes ในไฟล์สไลด์ แล้วรันสคริปต์นี้ใหม่ ไม่ต้องแก้ SCRIPT.md เอง
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(path.join(root, "public/slides/index.html"), "utf8");
const deck = JSON.parse(html.match(/<script id="deck-data"[^>]*>([\s\S]*?)<\/script>/)[1]);

const label = (s) => (s.kind === "backup" ? `สำรอง ${s.no}` : s.no == null || s.no === "" ? "ฉากเปิด" : `หน้า ${s.no}`);
const time = (sec) => (sec >= 60 ? `${Math.floor(sec / 60)} นาที${sec % 60 ? ` ${sec % 60} วินาที` : ""}` : `${sec} วินาที`);
const body = (notes) => notes.trim().split("\n").map((l) => (l.trim() ? l + "  " : "")).join("\n");

const main = deck.slides.filter((s) => s.kind !== "backup");
const backup = deck.slides.filter((s) => s.kind === "backup" && (s.notes || "").trim());

const total = {};
for (const s of main) total[s.speaker] = (total[s.speaker] || 0) + (s.seconds || 0);
const all = Object.values(total).reduce((a, b) => a + b, 0);

const out = [
  "# บทพูดนำเสนอปลายภาค CS263 กลุ่ม 5",
  "",
  "ไฟล์นี้สร้างจากบทพูดในสไลด์ `public/slides/index.html` ด้วย `node scripts/slides-script.mjs` ถ้าจะแก้บทพูด ให้แก้ในสไลด์แล้วรันใหม่",
  "",
  "`[คลิก n]` คือจังหวะกดถัดไปในหน้านั้น ข้อความในวงเล็บเหลี่ยมคือคำกำกับ ไม่ต้องพูดออกเสียง",
  "",
  "## ลำดับและเวลา",
  "",
  "| หน้า | เรื่อง | ผู้พูด | เวลา |",
  "|---|---|---|---|",
  ...main.map((s, i) => `| [${label(s)}](#s${i}) | ${s.title} | ${s.speaker} | ${time(s.seconds || 0)} |`),
  "",
  `รวมประมาณ ${time(all)}  ` ,
  Object.entries(total).map(([k, v]) => `${k} ${time(v)}`).join(", "),
  "",
];

for (const sec of deck.sections.filter((x) => x.id !== "bk")) {
  out.push(`## ${sec.title}`, "", sec.detail, "");
  main.forEach((s, i) => {
    if (s.section !== sec.id) return;
    const head = s.title.startsWith(label(s)) ? s.title : `${label(s)} ${s.title}`;
    out.push(`<a id="s${i}"></a>`, "", `### ${head}`, "", `**${s.speaker}**, ประมาณ ${time(s.seconds || 0)}`, "", body(s.notes || ""), "");
  });
}

if (backup.length) {
  const bk = deck.sections.find((x) => x.id === "bk");
  out.push(`## ${bk ? bk.title : "สไลด์สำรอง"}`, "", bk ? bk.detail : "", "");
  for (const s of backup) out.push(`### ${label(s)} ${s.title}`, "", body(s.notes), "");
}

const file = path.join(root, "docs/slides/SCRIPT.md");
writeFileSync(file, out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n");
console.log(`${path.relative(root, file)}  ${main.length} หน้า  สำรอง ${backup.length} หน้า`);
