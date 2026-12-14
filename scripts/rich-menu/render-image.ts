/**
 * วาดรูป Rich menu 6 ช่อง (2500×1686 PNG) จากข้อมูลใน src/lib/line/rich-menu.ts
 *   npm run line:rich-menu:image
 * ได้ไฟล์ scripts/rich-menu/rich-menu.png (commit ไว้ใน repo) รันใหม่เฉพาะเมื่อเปลี่ยนชื่อ/ไอคอนของช่อง
 *
 * ใช้ Chromium ของ Playwright วาด HTML ด้วยฟอนต์ Anuphan ตัวเดียวกับเว็บ (devDependency @fontsource/anuphan)
 * ถ้าเครื่องยังไม่มี Playwright:  npm i --no-save playwright && npx playwright install chromium
 */
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { ICON_PATHS } from "../../src/components/Icon";
import {
  RICH_MENU_CELLS,
  RICH_MENU_SIZE,
  richMenuCellBounds,
  validateRichMenuImage,
  type RichMenuIcon,
} from "../../src/lib/line/rich-menu";

const OUT = "scripts/rich-menu/rich-menu.png";
const root = process.cwd();
const req = createRequire(path.join(root, "package.json"));

// ไอคอนตามดีไซน์ (stroke 24×24) สองตัวแรกไม่มีในเว็บจึงวาดไว้ที่นี่
const ICONS: Record<RichMenuIcon, string> = {
  checkSquare: "M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h10M8.5 11.5l3 3L20 6",
  document: "M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM9 8h6M9 12h6M9 16h4",
  swap: ICON_PATHS.swap,
  external: ICON_PATHS.external,
  bell: ICON_PATHS.bell,
  chat: ICON_PATHS.chat,
};

const C = { ink: "#17171A", muted: "#55555F", line: "#E6E6EB", bg: "#FFFFFF" };

/** @font-face ของ Anuphan จาก @fontsource (ฝังเป็น data URL เพื่อไม่ต้องโหลดไฟล์จากเครื่องหรือเน็ตตอนวาด) */
function fontCss() {
  const dir = path.dirname(req.resolve("@fontsource/anuphan/package.json"));
  return ["500", "700"]
    .map((w) =>
      readFileSync(path.join(dir, `${w}.css`), "utf8").replace(
        /url\(\.\/files\/([^)]+\.woff2)\) format\('woff2'\), url\([^)]+\) format\('woff'\)/g,
        (_, f: string) =>
          `url(data:font/woff2;base64,${readFileSync(path.join(dir, "files", f)).toString("base64")}) format('woff2')`,
      ),
    )
    .join("\n");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function html() {
  const bounds = richMenuCellBounds();
  const cells = RICH_MENU_CELLS.map((cell, i) => {
    const b = bounds[i];
    // เส้นแบ่งช่อง: ขอบขวา (ยกเว้นคอลัมน์สุดท้าย) และขอบล่าง (ยกเว้นแถวล่าง)
    const right = b.x + b.width < RICH_MENU_SIZE.width ? `border-right:4px solid ${C.line};` : "";
    const bottom = b.y + b.height < RICH_MENU_SIZE.height ? `border-bottom:4px solid ${C.line};` : "";
    return `<div class="cell" style="left:${b.x}px;top:${b.y}px;width:${b.width}px;height:${b.height}px;${right}${bottom}">
  <svg width="190" height="190" viewBox="0 0 24 24" fill="none" stroke="${C.ink}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[cell.icon]}"/></svg>
  <div class="title">${esc(cell.title)}</div>
  <div class="sub">${esc(cell.subtitle)}</div>
</div>`;
  }).join("\n");
  return `<!doctype html><html lang="th"><head><meta charset="utf-8"><style>
${fontCss()}
html,body{margin:0;width:${RICH_MENU_SIZE.width}px;height:${RICH_MENU_SIZE.height}px;background:${C.bg};overflow:hidden}
body{position:relative;font-family:'Anuphan',sans-serif;color:${C.ink};-webkit-font-smoothing:antialiased}
.cell{position:absolute;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0}
.cell svg{margin-bottom:56px}
.title{font-weight:700;font-size:112px;line-height:1.3;white-space:nowrap}
.sub{font-weight:500;font-size:76px;line-height:1.4;color:${C.muted};white-space:nowrap;margin-top:18px}
</style></head><body>
${cells}
</body></html>`;
}

type Browser = {
  newPage(o: object): Promise<{
    setContent(h: string, o?: object): Promise<void>;
    evaluate<T>(fn: () => T | Promise<T>): Promise<T>;
    screenshot(o: object): Promise<Buffer>;
  }>;
  close(): Promise<void>;
};

async function main() {
  let chromium: { launch(): Promise<Browser> };
  try {
    ({ chromium } = req("playwright"));
  } catch {
    console.error("✗ ไม่พบ Playwright ติดตั้งชั่วคราวด้วย:  npm i --no-save playwright && npx playwright install chromium");
    process.exit(1);
  }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { ...RICH_MENU_SIZE }, deviceScaleFactor: 1 });
    await page.setContent(html(), { waitUntil: "load" });
    const fontsOk = await page.evaluate(async () => {
      await document.fonts.ready;
      return (
        document.fonts.check("700 112px Anuphan", "ตั้งค่าแจ้งเตือน") &&
        document.fonts.check("500 76px Anuphan", "ส่งข้อความถึงทีมไอที")
      );
    });
    if (!fontsOk) throw new Error("โหลดฟอนต์ Anuphan ไม่สำเร็จ (ตรวจว่าติดตั้ง devDependencies แล้ว: npm ci)");
    // ข้อความยาวเกินช่องหรือไม่
    const overflow = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>(".title,.sub")]
        .filter((el) => el.scrollWidth > (el.parentElement?.clientWidth ?? 0) - 120)
        .map((el) => el.textContent),
    );
    if (overflow.length) throw new Error(`ข้อความยาวเกินช่อง: ${overflow.join(", ")}`);
    const png = await page.screenshot({ type: "png", fullPage: false });
    const { errors } = validateRichMenuImage(png);
    if (errors.length) throw new Error(errors.join("; "));
    writeFileSync(OUT, png);
    console.log(`✓ ${OUT} (${RICH_MENU_SIZE.width}×${RICH_MENU_SIZE.height} px, ${(statSync(OUT).size / 1024).toFixed(0)} KB)`);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(`✗ ${(e as Error).message}`);
  process.exitCode = 1;
});
