import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as webhook } from "@/app/api/line/webhook/route";
import {
  buildRichMenu,
  CONTACT_ADMIN_TEXT,
  LineApiError,
  publishRichMenu,
  RICH_MENU_NAME,
  validateRichMenu,
  validateRichMenuImage,
  type RichMenu,
} from "@/lib/line/rich-menu";
import { liffDestination, liffTargetFromPath } from "@/lib/liff-path";

const LIFF_ID = "1234567890-AbCdEfGh";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Rich menu 6 ช่อง", () => {
  const menu = buildRichMenu(LIFF_ID);

  it("ขนาด 2500×1686 แบ่ง 3×2 ช่องปูเต็มรูปพอดี ไม่มีช่องว่างหรือทับกัน", () => {
    expect(menu.size).toEqual({ width: 2500, height: 1686 });
    expect(menu.selected).toBe(true);
    expect(menu.name).toBe(RICH_MENU_NAME);
    expect(menu.areas).toHaveLength(6);
    expect(validateRichMenu(menu)).toEqual([]);

    // นับทุกพิกเซล: ต้องอยู่ในช่องเดียวพอดี
    const hits = new Uint8Array(2500 * 1686);
    for (const { bounds: b } of menu.areas) {
      for (let y = b.y; y < b.y + b.height; y++) {
        for (let x = b.x; x < b.x + b.width; x++) hits[y * 2500 + x]++;
      }
    }
    expect(hits.every((v) => v === 1)).toBe(true);

    expect(menu.areas.map((a) => a.bounds)).toEqual([
      { x: 0, y: 0, width: 833, height: 843 },
      { x: 833, y: 0, width: 834, height: 843 },
      { x: 1667, y: 0, width: 833, height: 843 },
      { x: 0, y: 843, width: 833, height: 843 },
      { x: 833, y: 843, width: 834, height: 843 },
      { x: 1667, y: 843, width: 833, height: 843 },
    ]);
  });

  it("ลิงก์แต่ละช่องเปิดหน้าที่ถูกต้องผ่าน LIFF และช่องสุดท้ายส่งข้อความ ติดต่อผู้ดูแล", () => {
    expect(menu.areas.map((a) => a.action)).toEqual([
      { type: "uri", label: "ทบทวนรอบนี้", uri: `https://liff.line.me/${LIFF_ID}/review` },
      { type: "uri", label: "คำขอถึงฉัน", uri: `https://liff.line.me/${LIFF_ID}/requests` },
      { type: "uri", label: "ของฉัน", uri: `https://liff.line.me/${LIFF_ID}/mine` },
      { type: "uri", label: "เปิดเว็บเต็ม", uri: `https://liff.line.me/${LIFF_ID}/` },
      { type: "uri", label: "ตั้งค่าแจ้งเตือน", uri: `https://liff.line.me/${LIFF_ID}/account` },
      { type: "message", label: "ติดต่อผู้ดูแล", text: "ติดต่อผู้ดูแล" },
    ]);
  });

  it("ข้อความไม่เกินที่ LINE กำหนด", () => {
    expect([...menu.chatBarText].length).toBeLessThanOrEqual(14);
    expect(menu.chatBarText).toBe("เมนู");
    for (const a of menu.areas) expect([...a.action.label].length).toBeLessThanOrEqual(20);
  });

  it("ปฏิเสธ LIFF ID ผิดรูปแบบ (เช่นวาง URL เต็ม)", () => {
    expect(() => buildRichMenu(`https://liff.line.me/${LIFF_ID}`)).toThrow("LIFF ID ไม่ถูกต้อง");
    expect(() => buildRichMenu("")).toThrow("LIFF ID ไม่ถูกต้อง");
    expect(buildRichMenu(` ${LIFF_ID} `).areas[0].action).toMatchObject({ uri: `https://liff.line.me/${LIFF_ID}/review` });
  });

  it("ตรวจเจอเมนูที่ผิดข้อกำหนด", () => {
    const bad: RichMenu = structuredClone(menu);
    bad.chatBarText = "เมนูยาวเกินสิบสี่ตัวอักษร";
    bad.areas[1].bounds.x = 800; // ทับช่องแรก
    bad.areas.pop(); // เหลือที่ว่าง
    const errs = validateRichMenu(bad);
    expect(errs.some((e) => e.includes("chatBarText"))).toBe(true);
    expect(errs.some((e) => e.includes("ทับ"))).toBe(true);
    expect(errs.some((e) => e.includes("ไม่เต็มรูป"))).toBe(true);
  });

  it("รูปที่ commit ไว้เป็น PNG 2500×1686 ไม่เกิน 1 MB", () => {
    const png = readFileSync("scripts/rich-menu/rich-menu.png");
    expect(validateRichMenuImage(png)).toEqual({
      info: { type: "image/png", width: 2500, height: 1686 },
      errors: [],
    });
    expect(validateRichMenuImage(Buffer.from("not an image")).errors[0]).toContain("PNG หรือ JPEG");
  });
});

describe("สคริปต์สร้าง Rich menu ผ่าน Messaging API", () => {
  const image = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  const menu = buildRichMenu(LIFF_ID);

  function lineMock(overrides: Record<string, () => Response> = {}) {
    return vi.fn(async (url: string, init: RequestInit) => {
      const key = `${init.method} ${url}`;
      if (overrides[key]) return overrides[key]();
      if (key.endsWith("/v2/bot/richmenu/list")) {
        return Response.json({
          richmenus: [
            { richMenuId: "richmenu-old", name: RICH_MENU_NAME },
            { richMenuId: "richmenu-other", name: "เมนูอื่นที่ไม่ใช่ของสคริปต์" },
          ],
        });
      }
      if (key === "POST https://api.line.me/v2/bot/richmenu") return Response.json({ richMenuId: "richmenu-new" });
      return Response.json({});
    });
  }

  it("ตรวจ → สร้าง → อัปโหลดรูป → ตั้งเป็นค่าเริ่มต้น → ลบเฉพาะเมนูเก่าชื่อเดียวกัน", async () => {
    const fetchMock = lineMock();
    const out = await publishRichMenu({ token: "secret-token", menu, image, imageType: "image/png", fetch: fetchMock });
    expect(out).toEqual({ richMenuId: "richmenu-new", deleted: ["richmenu-old"], deleteFailed: [] });

    const calls = fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url}`);
    expect(calls).toEqual([
      "POST https://api.line.me/v2/bot/richmenu/validate",
      "GET https://api.line.me/v2/bot/richmenu/list",
      "POST https://api.line.me/v2/bot/richmenu",
      "POST https://api-data.line.me/v2/bot/richmenu/richmenu-new/content",
      "POST https://api.line.me/v2/bot/user/all/richmenu/richmenu-new",
      "DELETE https://api.line.me/v2/bot/richmenu/richmenu-old",
    ]);
    for (const [, init] of fetchMock.mock.calls) {
      expect((init.headers as Record<string, string>).Authorization).toBe("Bearer secret-token");
    }
    const [, validateInit] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(validateInit.body))).toEqual(menu);
    expect((validateInit.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    const [, uploadInit] = fetchMock.mock.calls[3];
    expect((uploadInit.headers as Record<string, string>)["Content-Type"]).toBe("image/png");
    expect(uploadInit.body).toBe(image);
  });

  it("LINE ตอบ error: บอก HTTP status + ข้อความจาก LINE ไม่เปิดเผย token และลบเมนูที่สร้างค้างไว้", async () => {
    const fetchMock = lineMock({
      "POST https://api-data.line.me/v2/bot/richmenu/richmenu-new/content": () =>
        new Response('{"message":"An image has already been uploaded to the richmenu"} secret-token', { status: 400 }),
    });
    const err = await publishRichMenu({ token: "secret-token", menu, image, imageType: "image/png", fetch: fetchMock }).catch((e) => e);
    expect(err).toBeInstanceOf(LineApiError);
    expect(err.status).toBe(400);
    expect(err.message).toContain("อัปโหลดรูป rich menu ไม่สำเร็จ (LINE ตอบ HTTP 400)");
    expect(err.message).toContain("An image has already been uploaded");
    expect(err.message).not.toContain("secret-token");

    const calls = fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url}`);
    expect(calls).not.toContain("POST https://api.line.me/v2/bot/user/all/richmenu/richmenu-new");
    expect(calls.at(-1)).toBe("DELETE https://api.line.me/v2/bot/richmenu/richmenu-new");
    expect(calls).not.toContain("DELETE https://api.line.me/v2/bot/richmenu/richmenu-old");
  });

  it("token ผิด: หยุดตั้งแต่ขั้นตรวจ พร้อมคำแนะนำ", async () => {
    const fetchMock = lineMock({
      "POST https://api.line.me/v2/bot/richmenu/validate": () =>
        new Response('{"message":"Authentication failed"}', { status: 401 }),
    });
    await expect(
      publishRichMenu({ token: "bad", menu, image, imageType: "image/png", fetch: fetchMock }),
    ).rejects.toThrow(/HTTP 401.*Authentication failed.*LINE_MESSAGING_CHANNEL_ACCESS_TOKEN/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await expect(publishRichMenu({ token: "", menu, image, imageType: "image/png", fetch: fetchMock })).rejects.toThrow(
      "ยังไม่ได้ตั้งค่า LINE_MESSAGING_CHANNEL_ACCESS_TOKEN",
    );
  });
});

describe("ลิงก์ใน Rich menu เปิดหน้าที่ถูกต้องผ่าน /liff", () => {
  it.each([
    ["requests", "/requests"],
    ["mine", "/mine"],
    ["review", "/review"],
    ["account", "/account"],
  ])("liff.line.me/<LIFF ID>/%s → /liff/%s → %s", (seg, page) => {
    // ขั้น 1: LINE เปิด endpoint พร้อม liff.state
    expect(liffDestination(`?liff.state=${encodeURIComponent(`/${seg}`)}`, liffTargetFromPath(undefined, { "liff.state": `/${seg}` }))).toBe(page);
    // ขั้น 2: liff.init() พาไป endpoint + path
    expect(liffTargetFromPath([seg], {})).toBe(page);
  });

  it("เปิดเว็บเต็ม (/) และ query ที่ LIFF เติมมาถูกตัดทิ้ง", () => {
    expect(liffDestination("?liff.state=%2F", "/")).toBe("/");
    expect(liffTargetFromPath(undefined, {})).toBe("/");
    expect(liffTargetFromPath([], { "liff.state": "/" })).toBe("/");
    expect(liffTargetFromPath(["requests", "abc"], { liffClientId: "1", liffRedirectUri: "x", code: "c", state: "s", tab: "sent" })).toBe("/requests/abc?tab=sent");
  });

  it("liff.state ที่พาออกนอกเว็บหรือวนกลับหน้า LIFF ใช้ไม่ได้", () => {
    expect(liffDestination("?liff.state=%2F%2Fevil.example", "/")).toBe("/");
    expect(liffDestination("?liff.state=https%3A%2F%2Fevil.example", "/mine")).toBe("/mine");
    expect(liffDestination("?liff.state=%2Fliff%2Fmine", "/")).toBe("/");
  });
});

describe("ช่อง ติดต่อผู้ดูแล", () => {
  it("กดแล้ว LINE ส่งข้อความ ติดต่อผู้ดูแล เข้า webhook บอทตอบช่องทางติดต่อ", async () => {
    vi.stubEnv("LINE_MESSAGING_CHANNEL_ACCESS_TOKEN", "token-123");
    const fetchMock = vi.fn(async () => Response.json({}));
    vi.stubGlobal("fetch", fetchMock);

    const body = JSON.stringify({
      destination: "Ubot",
      events: [
        {
          type: "message",
          replyToken: "reply-token-1",
          source: { type: "user", userId: "U-line-a" },
          message: { type: "text", id: "1", text: CONTACT_ADMIN_TEXT },
        },
      ],
    });
    const signature = createHmac("sha256", "test-messaging-secret").update(body).digest("base64");
    const res = await webhook(
      new Request("https://asset.example.test/api/line/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-line-signature": signature },
        body,
      }),
    );
    expect(res.status).toBe(200);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.line.me/v2/bot/message/reply");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer token-123");
    expect(JSON.parse(String(init.body))).toEqual({
      replyToken: "reply-token-1",
      messages: [{ type: "text", text: "ติดต่อผู้ดูแลระบบ งานไอที ห้อง 213" }],
    });
  });

  it("ลายเซ็นไม่ถูกต้อง: ไม่ตอบ", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const res = await webhook(
      new Request("https://asset.example.test/api/line/webhook", {
        method: "POST",
        headers: { "x-line-signature": "invalid" },
        body: JSON.stringify({ events: [{ type: "message", replyToken: "r", message: { type: "text", text: CONTACT_ADMIN_TEXT } }] }),
      }),
    );
    expect(res.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
