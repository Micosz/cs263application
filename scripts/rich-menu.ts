/**
 * สร้าง Rich menu 6 ช่องของ LINE OA ผ่าน Messaging API แล้วตั้งเป็นเมนูเริ่มต้นของทุกคน
 *
 *   npm run line:rich-menu -- --dry-run     ตรวจและแสดง JSON เท่านั้น ไม่ติดต่อ LINE
 *   npm run line:rich-menu                  สร้างจริง (รันซ้ำได้ เมนูเวอร์ชันเก่าที่สคริปต์เคยสร้างจะถูกลบ)
 *   npm run line:rich-menu -- --image <ไฟล์>  ใช้รูปอื่นแทน scripts/rich-menu/rich-menu.png
 *
 * อ่านค่าจาก .env.local / .env หรือ environment:
 *   NEXT_PUBLIC_LIFF_ID                    LIFF ID ที่ลิงก์ในเมนูจะเปิด
 *   LINE_MESSAGING_CHANNEL_ACCESS_TOKEN    token ของ Messaging API channel (ไม่ต้องใช้ตอน --dry-run)
 * คู่มือ: docs/LINE_SETUP.md หัวข้อ Rich menu
 */
import "./_env";
import { readFileSync } from "node:fs";
import {
  buildRichMenu,
  LineApiError,
  publishRichMenu,
  validateRichMenu,
  validateRichMenuImage,
} from "../src/lib/line/rich-menu";

const DEFAULT_IMAGE = "scripts/rich-menu/rich-menu.png";

function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

async function main() {
  const usage = "ใช้: npm run line:rich-menu -- [--dry-run] [--image <ไฟล์ PNG/JPEG>]";
  const args = process.argv.slice(2);
  let dryRun = false;
  let imagePath = DEFAULT_IMAGE;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--dry-run") dryRun = true;
    else if (args[i] === "--image" && args[i + 1]) imagePath = args[++i];
    else fail(`ไม่รู้จักตัวเลือก ${args[i]}\n${usage}`);
  }

  const liffId = process.env.NEXT_PUBLIC_LIFF_ID?.trim() ?? "";
  if (!liffId) fail("ยังไม่ได้ตั้งค่า NEXT_PUBLIC_LIFF_ID (LINE Login channel → แท็บ LIFF → LIFF ID) ใน .env.local หรือ environment");

  const token = process.env.LINE_MESSAGING_CHANNEL_ACCESS_TOKEN?.trim() ?? "";
  if (!dryRun && !token) {
    fail(
      "ยังไม่ได้ตั้งค่า LINE_MESSAGING_CHANNEL_ACCESS_TOKEN (Messaging API channel → แท็บ Messaging API → Channel access token)\n" +
        "ถ้าต้องการแค่ตรวจ ให้ใส่ --dry-run",
    );
  }

  let menu;
  try {
    menu = buildRichMenu(liffId);
  } catch (e) {
    fail((e as Error).message);
  }
  const menuErrors = validateRichMenu(menu);
  if (menuErrors.length) fail(`rich menu ไม่ผ่านข้อกำหนดของ LINE:\n  - ${menuErrors.join("\n  - ")}`);

  let image: Buffer;
  try {
    image = readFileSync(imagePath);
  } catch {
    fail(`เปิดไฟล์รูป ${imagePath} ไม่ได้`);
  }
  const { info, errors: imageErrors } = validateRichMenuImage(image, menu.size);
  if (imageErrors.length || !info) fail(`รูป ${imagePath} ใช้ไม่ได้:\n  - ${imageErrors.join("\n  - ")}`);

  console.log(`รูป: ${imagePath} (${info.type}, ${info.width}×${info.height} px, ${(image.length / 1024).toFixed(0)} KB)`);
  console.log("ช่องในเมนู:");
  for (const a of menu.areas) {
    const to = a.action.type === "uri" ? a.action.uri : `ส่งข้อความ “${a.action.text}”`;
    console.log(`  ${a.action.label.padEnd(16)} → ${to}`);
  }

  if (dryRun) {
    console.log("\nrich menu object (POST /v2/bot/richmenu):");
    console.log(JSON.stringify(menu, null, 2));
    console.log("\n✓ ตรวจผ่าน (dry run: ยังไม่ได้ติดต่อ LINE) ถ้าถูกต้องให้รันอีกครั้งโดยไม่ใส่ --dry-run");
    return;
  }

  console.log("");
  try {
    const out = await publishRichMenu({
      token,
      menu,
      image,
      imageType: info.type,
      log: (line) => console.log(line),
    });
    console.log(`\n✓ ตั้ง rich menu ${out.richMenuId} เป็นเมนูเริ่มต้นแล้ว`);
    if (out.deleteFailed.length) {
      console.log(`  (ลบเมนูเก่าไม่สำเร็จ ${out.deleteFailed.length} รายการ ไม่กระทบเมนูใหม่ รันซ้ำภายหลังเพื่อลบได้)`);
    }
    console.log("ตรวจผล: เปิดแชท OA ในแอป LINE บนมือถือ (ถ้ายังไม่ขึ้น ให้ออกจากห้องแชทแล้วเข้าใหม่)");
  } catch (e) {
    if (e instanceof LineApiError) fail(e.message);
    throw e;
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
