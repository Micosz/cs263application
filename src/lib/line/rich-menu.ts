/**
 * Rich menu ของ LINE OA (เมนู 6 ช่องใต้แชท ตามดีไซน์)
 *
 * ไฟล์นี้เป็นแหล่งเดียวของ "ช่องไหนชื่ออะไร ไปไหน" ใช้ทั้ง
 * - สคริปต์สร้างเมนูผ่าน Messaging API: `npm run line:rich-menu` (scripts/rich-menu.ts)
 * - สคริปต์วาดรูปเมนู: `npm run line:rich-menu:image` (scripts/rich-menu/render-image.ts)
 *
 * ข้อกำหนดของ LINE (developers.line.biz → Messaging API reference → Rich menu):
 * - รูป JPEG/PNG ไม่เกิน 1 MB กว้าง 800–2500 px สูง ≥ 250 px และ กว้าง/สูง ≥ 1.45
 * - name ≤ 300 ตัวอักษร, chatBarText ≤ 14, areas ≤ 20, action label ≤ 20, message text ≤ 300
 */

/** ขนาดแบบ Large ของ OA Manager (ใช้รูปเดียวกันอัปโหลดเองใน OA Manager ได้ถ้าไม่ใช้สคริปต์) */
export const RICH_MENU_SIZE = { width: 2500, height: 1686 } as const;
export const RICH_MENU_COLUMNS = 3;
export const RICH_MENU_ROWS = 2;
/** ใช้หาเมนูเวอร์ชันเก่าที่สคริปต์เคยสร้าง เพื่อลบทิ้งหลังสร้างเวอร์ชันใหม่ (ผู้ใช้ไม่เห็น) */
export const RICH_MENU_NAME = "asset-tracker-main";
/** ข้อความบนแถบเปิด/ปิดเมนูใต้แชท */
export const RICH_MENU_CHAT_BAR_TEXT = "เมนู";
/** ข้อความที่ช่อง "ติดต่อผู้ดูแล" ส่งเข้าแชท (webhook ตอบกลับ ดู src/app/api/line/webhook/route.ts) */
export const CONTACT_ADMIN_TEXT = "ติดต่อผู้ดูแล";
export const RICH_MENU_IMAGE_MAX_BYTES = 1024 * 1024;

export type RichMenuIcon = "checkSquare" | "swap" | "document" | "external" | "bell" | "chat";

export type RichMenuCell = {
  /** ข้อความตัวใหญ่ในรูป และใช้เป็น action label (เสียงอ่านของ accessibility) */
  title: string;
  /** ข้อความตัวเล็กใต้ชื่อในรูป */
  subtitle: string;
  icon: RichMenuIcon;
  /** liff = เปิดหน้าเว็บผ่าน LIFF (เข้าสู่ระบบอัตโนมัติ), message = ส่งข้อความเข้าแชทให้บอทตอบ */
  target: { type: "liff"; path: string } | { type: "message"; text: string };
};

/** เรียงซ้ายไปขวา บนลงล่าง ตามดีไซน์ (docs/figma/Container-17.png) */
export const RICH_MENU_CELLS: readonly RichMenuCell[] = [
  { title: "ทบทวนรอบนี้", subtitle: "เปิดในหน้าต่าง", icon: "checkSquare", target: { type: "liff", path: "/review" } },
  { title: "คำขอถึงฉัน", subtitle: "ตอบรับ / ปฏิเสธ", icon: "swap", target: { type: "liff", path: "/requests" } },
  { title: "ของฉัน", subtitle: "รายการที่รับผิดชอบ", icon: "document", target: { type: "liff", path: "/mine" } },
  { title: "เปิดเว็บเต็ม", subtitle: "ย้าย / ส่งต่อ / ค้นหา", icon: "external", target: { type: "liff", path: "/" } },
  { title: "ตั้งค่าแจ้งเตือน", subtitle: "เลือกเรื่องที่จะแจ้ง", icon: "bell", target: { type: "liff", path: "/account" } },
  { title: "ติดต่อผู้ดูแล", subtitle: "ส่งข้อความถึงทีมไอที", icon: "chat", target: { type: "message", text: CONTACT_ADMIN_TEXT } },
];

export type RichMenuBounds = { x: number; y: number; width: number; height: number };
export type RichMenuAction =
  | { type: "uri"; label: string; uri: string }
  | { type: "message"; label: string; text: string };
export type RichMenu = {
  size: { width: number; height: number };
  selected: boolean;
  name: string;
  chatBarText: string;
  areas: { bounds: RichMenuBounds; action: RichMenuAction }[];
};

/** LIFF ID รูปแบบ <Channel ID ตัวเลข>-<รหัส> เช่น 1234567890-AbCdEfGh */
export const isValidLiffId = (liffId: string) => /^\d{6,}-[A-Za-z0-9]{6,}$/.test(liffId);

/** แบ่งความยาว total เป็น n ช่องเต็มพิกเซลไม่มีช่องว่าง (เศษไปอยู่ช่องกลาง เช่น 2500 → 833, 834, 833) */
function split(total: number, n: number): { start: number; size: number }[] {
  const edges = Array.from({ length: n + 1 }, (_, i) => Math.round((total * i) / n));
  return edges.slice(0, n).map((start, i) => ({ start, size: edges[i + 1] - start }));
}

/** ตำแหน่งของแต่ละช่องบนรูป (เรียงเหมือน RICH_MENU_CELLS) ใช้ทั้งพื้นที่กดและตอนวาดรูป */
export function richMenuCellBounds(): RichMenuBounds[] {
  const cols = split(RICH_MENU_SIZE.width, RICH_MENU_COLUMNS);
  const rows = split(RICH_MENU_SIZE.height, RICH_MENU_ROWS);
  return rows.flatMap((r) =>
    cols.map((c) => ({ x: c.start, y: r.start, width: c.size, height: r.size })),
  );
}

export const liffUrl = (liffId: string, path: string) =>
  `https://liff.line.me/${liffId}${path.startsWith("/") ? path : `/${path}`}`;

/** สร้าง rich menu object สำหรับ POST /v2/bot/richmenu */
export function buildRichMenu(liffId: string): RichMenu {
  const id = liffId.trim();
  if (!isValidLiffId(id)) {
    throw new Error(
      `LIFF ID ไม่ถูกต้อง: "${liffId}" (ต้องเป็นรูปแบบ 1234567890-AbCdEfGh จาก LINE Login channel → แท็บ LIFF ไม่ใช่ URL เต็ม)`,
    );
  }
  const bounds = richMenuCellBounds();
  return {
    size: { ...RICH_MENU_SIZE },
    selected: true,
    name: RICH_MENU_NAME,
    chatBarText: RICH_MENU_CHAT_BAR_TEXT,
    areas: RICH_MENU_CELLS.map((cell, i) => ({
      bounds: bounds[i],
      action:
        cell.target.type === "liff"
          ? { type: "uri", label: cell.title, uri: liffUrl(id, cell.target.path) }
          : { type: "message", label: cell.title, text: cell.target.text },
    })),
  };
}

/** นับความยาวแบบ LINE (นับตาม code point; สระ/วรรณยุกต์ไทยนับเป็น 1 ตัว) */
const len = (s: string) => [...s].length;

/** ตรวจ rich menu ตามข้อกำหนดของ LINE ก่อนส่ง คืนรายการปัญหา (ว่าง = ผ่าน) */
export function validateRichMenu(menu: RichMenu): string[] {
  const errs: string[] = [];
  const { width: W, height: H } = menu.size;
  if (W < 800 || W > 2500) errs.push(`ความกว้าง ${W} ต้องอยู่ระหว่าง 800–2500`);
  if (H < 250) errs.push(`ความสูง ${H} ต้องไม่น้อยกว่า 250`);
  if (W / H < 1.45) errs.push(`สัดส่วนกว้าง/สูง ${(W / H).toFixed(2)} ต้องไม่น้อยกว่า 1.45`);
  if (!menu.name || len(menu.name) > 300) errs.push("name ต้องมี 1–300 ตัวอักษร");
  if (!menu.chatBarText || len(menu.chatBarText) > 14) errs.push(`chatBarText "${menu.chatBarText}" ต้องมี 1–14 ตัวอักษร`);
  if (!menu.areas.length || menu.areas.length > 20) errs.push("areas ต้องมี 1–20 ช่อง");

  let covered = 0;
  menu.areas.forEach(({ bounds: b, action: a }, i) => {
    const n = `ช่องที่ ${i + 1}`;
    if (b.x < 0 || b.y < 0 || b.width <= 0 || b.height <= 0 || b.x + b.width > W || b.y + b.height > H) {
      errs.push(`${n} อยู่นอกรูป`);
    }
    covered += b.width * b.height;
    menu.areas.slice(i + 1).forEach(({ bounds: o }, j) => {
      const overlap =
        b.x < o.x + o.width && o.x < b.x + b.width && b.y < o.y + o.height && o.y < b.y + b.height;
      if (overlap) errs.push(`${n} ทับกับช่องที่ ${i + j + 2}`);
    });
    if (!a.label || len(a.label) > 20) errs.push(`${n} label "${a.label}" ต้องมี 1–20 ตัวอักษร`);
    if (a.type === "uri" && (!/^https:\/\//.test(a.uri) || len(a.uri) > 1000)) {
      errs.push(`${n} uri ต้องขึ้นต้นด้วย https:// และยาวไม่เกิน 1000`);
    }
    if (a.type === "message" && (!a.text || len(a.text) > 300)) errs.push(`${n} ข้อความต้องมี 1–300 ตัวอักษร`);
  });
  // ไม่ทับกัน + พื้นที่รวมเท่ารูป = ปูเต็มรูปพอดี ไม่มีจุดที่กดแล้วไม่เกิดอะไร
  if (covered !== W * H) errs.push(`ช่องทั้งหมดรวม ${covered} px² ไม่เต็มรูป (${W * H} px²)`);
  return errs;
}

export type ImageInfo = { type: "image/png" | "image/jpeg"; width: number; height: number };

/** อ่านชนิดและขนาดรูปจาก header ของไฟล์ PNG/JPEG (ไม่ต้องใช้ไลบรารีเพิ่ม) */
export function readImageInfo(buf: Uint8Array): ImageInfo | null {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.length >= 24 && png.every((b, i) => buf[i] === b)) {
    return { type: "image/png", width: dv.getUint32(16), height: dv.getUint32(20) };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let p = 2;
    while (p + 9 < buf.length) {
      if (buf[p] !== 0xff) return null;
      const marker = buf[p + 1];
      const segLen = dv.getUint16(p + 2);
      // SOF0–SOF15 ยกเว้น DHT(C4) JPG(C8) DAC(CC)
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { type: "image/jpeg", height: dv.getUint16(p + 5), width: dv.getUint16(p + 7) };
      }
      p += 2 + segLen;
    }
  }
  return null;
}

/** ตรวจรูปตามข้อกำหนดของ LINE และต้องมีขนาดเท่ากับ size ของเมนู (พื้นที่กดจะได้ตรงกับรูป) */
export function validateRichMenuImage(
  buf: Uint8Array,
  size: { width: number; height: number } = RICH_MENU_SIZE,
): { info: ImageInfo | null; errors: string[] } {
  const info = readImageInfo(buf);
  const errors: string[] = [];
  if (!info) errors.push("ไฟล์รูปต้องเป็น PNG หรือ JPEG");
  else if (info.width !== size.width || info.height !== size.height) {
    errors.push(`รูปขนาด ${info.width}×${info.height} px ต้องเท่ากับเมนู ${size.width}×${size.height} px`);
  }
  if (buf.length > RICH_MENU_IMAGE_MAX_BYTES) {
    errors.push(`รูปขนาด ${(buf.length / 1024).toFixed(0)} KB เกิน 1 MB ที่ LINE รับ`);
  }
  return { info, errors };
}

// ---------- เรียก Messaging API ----------

export const LINE_API = "https://api.line.me";
export const LINE_DATA_API = "https://api-data.line.me";

export class LineApiError extends Error {
  constructor(
    public step: string,
    public status: number | null,
    detail: string,
  ) {
    super(`${step} ไม่สำเร็จ${status ? ` (LINE ตอบ HTTP ${status})` : ""}: ${detail}`);
  }
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export type PublishOptions = {
  token: string;
  menu: RichMenu;
  image: Uint8Array;
  imageType: ImageInfo["type"];
  fetch?: FetchLike;
  log?: (line: string) => void;
};

export type PublishResult = { richMenuId: string; deleted: string[]; deleteFailed: string[] };

/**
 * สร้าง rich menu บน LINE OA แล้วตั้งเป็นเมนูเริ่มต้นของทุกคน
 * ตรวจ → สร้าง → อัปโหลดรูป → ตั้งเป็นค่าเริ่มต้น → ลบเมนูชื่อเดียวกันที่สคริปต์เคยสร้างไว้
 * (LINE แก้รูปของเมนูเดิมไม่ได้ ต้องสร้างใหม่ทุกครั้ง)
 */
export async function publishRichMenu(opts: PublishOptions): Promise<PublishResult> {
  const doFetch: FetchLike = opts.fetch ?? ((url, init) => fetch(url, init));
  const log = opts.log ?? (() => {});
  if (!opts.token) throw new LineApiError("เตรียมเรียก LINE", null, "ยังไม่ได้ตั้งค่า LINE_MESSAGING_CHANNEL_ACCESS_TOKEN");
  const auth = { Authorization: `Bearer ${opts.token}` };

  async function call(step: string, url: string, init: RequestInit = {}) {
    let res: Response;
    try {
      res = await doFetch(url, {
        ...init,
        headers: { ...auth, ...(init.headers as Record<string, string> | undefined) },
        signal: AbortSignal.timeout(20_000),
      });
    } catch (e) {
      throw new LineApiError(step, null, `เชื่อมต่อ LINE ไม่ได้ (${(e as Error).message})`);
    }
    const text = await res.text().catch(() => "");
    if (!res.ok) {
      const hint =
        res.status === 401
          ? " → ตรวจ LINE_MESSAGING_CHANNEL_ACCESS_TOKEN (ต้องเป็น token ของ Messaging API channel และยังไม่ถูก reissue)"
          : res.status === 429
            ? " → LINE ให้สร้าง/ลบ rich menu ได้ชั่วโมงละ 100 ครั้ง รอสักพักแล้วรันใหม่"
            : "";
      // กันไม่ให้ token หลุดออกไปในข้อความ error ไม่ว่ากรณีใด
      const body = (text || res.statusText).replaceAll(opts.token, "***").slice(0, 1000);
      throw new LineApiError(step, res.status, `${body}${hint}`);
    }
    try {
      return (text ? JSON.parse(text) : {}) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  const json = { "Content-Type": "application/json" };
  const body = JSON.stringify(opts.menu);

  log("1/5 ตรวจ rich menu กับ LINE");
  await call("ตรวจ rich menu", `${LINE_API}/v2/bot/richmenu/validate`, { method: "POST", headers: json, body });

  const list = await call("อ่านรายการ rich menu เดิม", `${LINE_API}/v2/bot/richmenu/list`, { method: "GET" });
  const old = ((list.richmenus as { richMenuId: string; name: string }[] | undefined) ?? [])
    .filter((m) => m.name === opts.menu.name)
    .map((m) => m.richMenuId);

  log("2/5 สร้าง rich menu");
  const created = await call("สร้าง rich menu", `${LINE_API}/v2/bot/richmenu`, { method: "POST", headers: json, body });
  const richMenuId = String(created.richMenuId ?? "");
  if (!richMenuId) throw new LineApiError("สร้าง rich menu", null, "LINE ไม่ได้ส่ง richMenuId กลับมา");
  log(`   ได้ richMenuId ${richMenuId}`);

  try {
    log("3/5 อัปโหลดรูป");
    await call("อัปโหลดรูป rich menu", `${LINE_DATA_API}/v2/bot/richmenu/${richMenuId}/content`, {
      method: "POST",
      headers: { "Content-Type": opts.imageType },
      body: opts.image as BodyInit,
    });
    log("4/5 ตั้งเป็นเมนูเริ่มต้นของทุกคน");
    await call("ตั้งเป็น rich menu เริ่มต้น", `${LINE_API}/v2/bot/user/all/richmenu/${richMenuId}`, { method: "POST" });
  } catch (e) {
    // ไม่ทิ้งเมนูครึ่ง ๆ กลาง ๆ ไว้ (เมนูเดิมยังเป็นค่าเริ่มต้นเหมือนก่อนรัน)
    await call("ลบ rich menu ที่สร้างไม่สำเร็จ", `${LINE_API}/v2/bot/richmenu/${richMenuId}`, { method: "DELETE" }).catch(() => {});
    throw e;
  }

  log(old.length ? `5/5 ลบเมนูเวอร์ชันเก่า ${old.length} รายการ` : "5/5 ไม่มีเมนูเวอร์ชันเก่าให้ลบ");
  const deleted: string[] = [];
  const deleteFailed: string[] = [];
  for (const id of old) {
    if (id === richMenuId) continue;
    try {
      await call("ลบ rich menu เก่า", `${LINE_API}/v2/bot/richmenu/${id}`, { method: "DELETE" });
      deleted.push(id);
    } catch (e) {
      deleteFailed.push(id);
      log(`   ลบ ${id} ไม่ได้ (ไม่กระทบเมนูใหม่): ${(e as Error).message}`);
    }
  }
  return { richMenuId, deleted, deleteFailed };
}
