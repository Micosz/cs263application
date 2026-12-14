# ตั้งค่า LINE (ทำหลังได้โดเมน Vercel แล้ว)

ตลอดคู่มือนี้ `https://<โดเมน>` = URL โปรเจกต์บน Vercel เช่น `https://asset-tracker.vercel.app` (ตรงกับ `APP_BASE_URL`)

ระบบใช้ LINE 2 ส่วน **ต้องอยู่ใน Provider เดียวกัน** (ไม่งั้น LINE userId จากการล็อกอินจะใช้ส่งข้อความไม่ได้)

| ส่วน | ใช้ทำอะไร | ค่าที่ได้ → ตัวแปร |
|---|---|---|
| LINE Login channel (+ LIFF) | เข้าสู่ระบบบนเว็บ และเปิดหน้าเว็บในแอป LINE | `LINE_LOGIN_CHANNEL_ID`, `LINE_LOGIN_CHANNEL_SECRET`, `NEXT_PUBLIC_LIFF_ID` |
| Messaging API channel (LINE Official Account) | ส่งข้อความแจ้งคำขอ / รับ webhook | `LINE_MESSAGING_CHANNEL_ACCESS_TOKEN`, `LINE_MESSAGING_CHANNEL_SECRET` |

URL ที่ต้องเอาไปกรอกใน LINE:

| ช่องใน LINE | ค่า | route ในโค้ด |
|---|---|---|
| LINE Login → Callback URL | `https://<โดเมน>/api/auth/line/callback` | `src/app/api/auth/line/callback/route.ts` |
| LIFF → Endpoint URL | `https://<โดเมน>/liff` | `src/app/liff/[[...path]]/page.tsx` |
| Messaging API → Webhook URL | `https://<โดเมน>/api/line/webhook` | `src/app/api/line/webhook/route.ts` |

---

## ขั้น 1 · สร้าง LINE Official Account + Messaging API channel

1. **เข้าเมนู:** <https://manager.line.biz> → Create account (สร้าง LINE Official Account เช่น “ครุภัณฑ์ วิทยาการคอมพิวเตอร์ มธ.”)
2. **เข้าเมนู:** OA Manager → ⚙ Settings → **Messaging API** → Enable Messaging API → เลือก/สร้าง **Provider** (จำชื่อไว้ ต้องใช้ซ้ำในขั้น 2)
3. **เข้าเมนู:** OA Manager → Settings → **Response settings** → ปิด *Auto-response messages* (ระบบตอบผ่าน webhook เอง) และเปิด *Webhooks*
4. **เข้าเมนู:** <https://developers.line.biz/console> → Provider → channel ประเภท Messaging API ที่เพิ่งเกิด
   - แท็บ **Basic settings** → *Channel secret* → กรอกเป็น `LINE_MESSAGING_CHANNEL_SECRET`
   - แท็บ **Messaging API** → *Channel access token (long-lived)* → **Issue** → กรอกเป็น `LINE_MESSAGING_CHANNEL_ACCESS_TOKEN`
   - แท็บ **Messaging API** → *Webhook URL* → `https://<โดเมน>/api/line/webhook` → Update → เปิด **Use webhook**
5. **ตรวจผล:** กด **Verify** ข้าง Webhook URL ต้องขึ้น *Success* (ถ้าได้ 401 แปลว่า `LINE_MESSAGING_CHANNEL_SECRET` บน Vercel ไม่ตรงหรือยังไม่ redeploy)
   แล้วสแกน QR ในแท็บ Messaging API เพิ่มเพื่อน → พิมพ์ “รับ” ในแชท → บอทตอบว่า “ระบบยังไม่ได้บันทึกคำตอบ กรุณากด “ดูคำขอ” …”

## ขั้น 2 · สร้าง LINE Login channel (Provider เดียวกัน)

1. **เข้าเมนู:** LINE Developers Console → Provider เดียวกับขั้น 1 → **Create a new channel → LINE Login**
   - App types: เลือก **Web app** (LIFF ต้องการ)
2. แท็บ **Basic settings**
   - *Channel ID* → `LINE_LOGIN_CHANNEL_ID`
   - *Channel secret* → `LINE_LOGIN_CHANNEL_SECRET`
   - *Linked LINE Official Account* (บางเวอร์ชันชื่อ “Add friend option”) → เลือก OA จากขั้น 1 — เพื่อให้หน้าล็อกอินชวนเพิ่มเพื่อน (`bot_prompt=aggressive`) ผู้ใช้ต้องเป็นเพื่อนกับ OA จึงจะได้รับข้อความ
3. แท็บ **LINE Login** → *Callback URL* → `https://<โดเมน>/api/auth/line/callback`
4. แท็บ **LIFF → Add**
   - Size: **Full**
   - Endpoint URL: `https://<โดเมน>/liff`
   - Scopes: ติ๊ก **openid** และ **profile**
   - Add friend option: **On (Aggressive)**
   - บันทึกแล้วคัดลอก *LIFF ID* (เช่น `1234567890-AbCdEfGh`) → `NEXT_PUBLIC_LIFF_ID`
5. ระหว่างทดลอง channel อยู่สถานะ **Developing**: เฉพาะคนที่อยู่ในแท็บ **Roles** (Admin/Tester) ล็อกอินได้ → เพิ่มบัญชี LINE ที่จะใช้ทดสอบเป็น Tester หรือกด **Publish** เมื่อพร้อมใช้จริง

## ขั้น 3 · ใส่ค่าใน Vercel แล้ว Redeploy

Vercel → Project → Settings → Environment Variables → ใส่ 5 ค่าด้านบน + `APP_BASE_URL=https://<โดเมน>` → Deployments → **Redeploy**
(`NEXT_PUBLIC_LIFF_ID` ถูกฝังตอน build ต้อง redeploy ทุกครั้งที่เปลี่ยน)

**ตรวจผล:**
- เปิด `https://<โดเมน>/login` บนคอม → ปุ่ม “เข้าสู่ระบบด้วย LINE” เป็นสีเขียว → กดแล้วไปหน้า `access.line.me` → ยอมรับ → กลับมาที่ `/link` (ยังไม่ผูกบัญชี) = ใช้ได้
- ถ้าเจอ “redirect_uri does not match” ที่หน้า LINE → Callback URL ในขั้น 2.3 ไม่ตรงกับ `APP_BASE_URL` + `/api/auth/line/callback`

## ขั้น 4 · ผูกบัญชี LINE กับผู้ใช้ในระบบ

ระบบรู้จักผู้ใช้จากตาราง `users` (ชื่อผู้ใช้ TU) ใช้ได้เฉพาะบุคลากรที่ผู้ดูแลระบบเพิ่มไว้ ครั้งแรกต้องผูก LINE ด้วยรหัสใช้ครั้งเดียว

**ออกรหัสจากหน้าเว็บ (วิธีหลัก):** ผู้ดูแลระบบเปิด `https://<โดเมน>/admin` → **ผู้ใช้และการเชื่อม LINE** → เลือกผู้ใช้ (หรือ “เพิ่มผู้ใช้” ถ้ายังไม่มี) → **ออกรหัสเชื่อมบัญชี** → “ออกรหัส”
ได้รหัสเช่น `K7QM-3XPA` (อายุ 7 วัน แสดงครั้งเดียว ปิดหน้าต่างแล้วดูอีกไม่ได้ ถ้าหายให้ออกใหม่) กด “คัดลอกข้อความ” แล้วส่งให้เจ้าของบัญชี

**ทางเลือก: สคริปต์** (ใช้ตอนยังไม่มีผู้ดูแลระบบที่เข้าเว็บได้ ต้องมี `DATABASE_URL` ของฐานข้อมูลจริง)

```bash
DATABASE_URL="postgres://...unpooled..." npm run link-code -- aree.s
```

ผู้ดูแลระบบคนแรกยังต้องตั้งด้วยสคริปต์ `npm run make-admin` (ดู docs/DEVELOPMENT.md ข้อ 6.4) แล้วออกรหัสให้ตัวเองด้วย `link-code`

เจ้าของบัญชีเปิด `https://<โดเมน>/login` (หรือ `https://liff.line.me/<LIFF ID>` ในแอป LINE) → เข้าสู่ระบบด้วย LINE → หน้า “เชื่อม LINE กับบัญชีของคุณ” → กรอกชื่อผู้ใช้ TU + รหัส → “เชื่อมบัญชี”

**ตรวจผล:** หน้า “บัญชี” ขึ้น “เชื่อมกับ <ชื่อ LINE> แล้ว” และหน้า `/admin/users` ช่อง LINE ของผู้ใช้นั้นขึ้น “เชื่อมแล้ว”
(ข้อมูลตัวอย่างจาก `db:seed` ใช้ LINE userId สมมติ `Udemo-...` การผูกจริงจะเขียนทับให้เอง)

**ผูกผิดคน** (เช่นทดสอบแล้ว LINE ของคุณไปผูกกับผู้ใช้ตัวอย่าง `aree.s` พอล็อกอินจึงกลายเป็นคุณอารีย์): ผู้ดูแลระบบเปิดผู้ใช้นั้นใน `/admin/users` → **ยกเลิกการเชื่อม LINE** (ระบบออกจากระบบทุกอุปกรณ์ที่ล็อกอินเป็นผู้ใช้นั้นด้วย) แล้วออกรหัสให้บัญชีจริงของคุณ
เมื่อมีผู้ใช้จริงครบแล้ว ควรปิดการใช้งานผู้ใช้ตัวอย่างจาก seed ในฐานข้อมูลจริง

## ขั้น 5 · ทดลองรับข้อความจริงด้วยสองบัญชี

เตรียม LINE 2 บัญชี (เช่น มือถือคุณ = A, มือถือเพื่อน/อีกเครื่อง = B) ทั้งคู่ต้อง (1) เพิ่ม OA เป็นเพื่อน (2) อยู่ใน Roles ถ้า channel ยัง Developing

1. ออกรหัสแล้วผูก: A → `aree.s`, B → `boonmee.k` (ขั้น 4) ถ้าทดสอบบนฐานข้อมูลจริง เสร็จแล้วให้ยกเลิกการเชื่อม LINE ของผู้ใช้ตัวอย่างที่หน้า `/admin/users` แล้วผูกกับผู้ใช้จริงของแต่ละคน
2. A เปิดเว็บ → ของฉัน → เลือกครุภัณฑ์ → ย้าย / ส่งต่อ → แท็บ “ส่งต่อ” → เลือกคุณบุญมี → ใส่เหตุผล → ส่งคำขอ
   - หน้า “ส่งคำขอแล้ว” ต้องขึ้น “แจ้งคุณบุญมีทาง LINE แล้ว” (ถ้าขึ้นกล่องสีส้ม ให้อ่าน “สาเหตุ” ในกล่อง)
3. B ได้ข้อความจาก OA “คุณอารีย์ขอส่งต่อครุภัณฑ์ให้คุณ” + ชื่อครุภัณฑ์ + ปุ่ม **ดูคำขอ**
   → กดปุ่ม → เปิดหน้าต่างในแอป LINE (`https://liff.line.me/<LIFF ID>/requests/<id>`) → เข้าสู่ระบบอัตโนมัติ → เปิดคำขอนั้นทันที
4. B กด “รับเครื่องนี้” → ยืนยัน → A ได้ข้อความ “คุณบุญมีรับ … แล้ว”
   (ทดลองอีกครั้งด้วย “ไม่รับ” → A ได้ข้อความ “ปฏิเสธ” พร้อมเหตุผล)
5. ตรวจผลการส่งที่บันทึกจริง:

```sql
select kind, status, http_status, error, attempts, created_at
from notifications order by created_at desc limit 10;
```

`status = sent` คือ LINE รับข้อความแล้ว, `failed` มี `http_status`/`error` จาก LINE, `skipped` มีเหตุผล (เช่น ผู้รับยังไม่เชื่อม LINE)

## แจ้งเตือนรอบทบทวน

เมื่อรอบทบทวนเปิด ระบบส่งข้อความ “เปิดรอบทบทวนครุภัณฑ์แล้ว” พร้อมจำนวนรายการที่รับผิดชอบ เวลาปิดรอบ และปุ่ม **เริ่มทบทวน** (`https://liff.line.me/<LIFF ID>/review`) ถึงผู้ใช้ที่ใช้งานอยู่ซึ่งรับผิดชอบครุภัณฑ์ที่ต้องทบทวน และเมื่อเหลือไม่เกิน 7 วันก่อนปิดรอบ จะส่ง “เหลืออีก N รายการที่ยังไม่ได้ทบทวน” พร้อมปุ่ม **ทบทวนต่อ** เฉพาะคนที่ยังไม่ครบ (คนละครั้งต่อรอบ)

- **ส่งเอง:** ผู้ดูแลระบบ → รอบทบทวนและแจ้งเตือน (`/admin/rounds`) → เลือกรอบที่เปิดอยู่ → “ส่งแจ้งเตือนเปิดรอบ” หรือ “เตือนคนที่ยังไม่ครบ”
- **ส่งอัตโนมัติ:** ตั้ง `CRON_SECRET` บน Vercel (ดู [DEVELOPMENT.md](DEVELOPMENT.md) หัวข้อ 6.5) แล้ว Vercel Cron เรียก `/api/cron/review-rounds` วันละครั้งประมาณ 08:00 น.
- ผู้ใช้ที่ปิด “เปิดรอบทบทวน และเตือนก่อนปิด 7 วัน” ในหน้าบัญชี หรือยังไม่เชื่อม LINE จะไม่ได้รับ (บันทึกเป็น `skipped` พร้อมเหตุผล)
- กดซ้ำหรือ cron รันซ้ำได้ ไม่ส่งซ้ำคนที่ได้รับแล้ว คนที่ `failed` หรือ `skipped` จะถูกลองใหม่ (ใช้ `X-Line-Retry-Key` เดิม) เช่น คนที่เพิ่งเชื่อม LINE จะได้รับในครั้งถัดไป

**ตรวจผล:** หน้ารอบ (`/admin/rounds/<id>`) หัวข้อ “ผลการส่งแจ้งเตือน” แสดงสถานะและเหตุผลของแต่ละคน หรือดูในฐานข้อมูล

```sql
select n.kind, u.username, n.status, n.http_status, n.error, n.attempts, n.sent_at
from notifications n join users u on u.id = n.recipient_id
where n.round_id = (select id from review_rounds where name = '<ชื่อรอบ>')
order by n.kind, n.status;
```

แถวแจ้งเตือนรอบทบทวนมี `round_id` และ `request_id = null` (แถวของคำขอส่งต่อกลับกัน) หนึ่งแถวต่อ (รอบ, ประเภท, ผู้รับ) ระหว่างพัฒนาดูข้อความที่ระบบสร้างได้ที่ `/dev/line-outbox`

## แก้ปัญหาที่พบบ่อย

| อาการ | สาเหตุ / วิธีแก้ |
|---|---|
| ส่งข้อความ `failed` 400 “The property, 'to', in the request body is invalid” | LINE userId มาจาก Provider อื่น → LINE Login กับ Messaging API ต้องอยู่ Provider เดียวกัน แล้วผูกบัญชีใหม่ |
| `failed` 403 หรือ B ไม่ได้รับ | B ยังไม่เพิ่ม OA เป็นเพื่อน / บล็อก OA |
| `failed` 401 | `LINE_MESSAGING_CHANNEL_ACCESS_TOKEN` ผิดหรือถูก reissue |
| `skipped` “ยังไม่ได้ตั้งค่า …” | ยังไม่ใส่ env บน Vercel หรือยังไม่ redeploy |
| `skipped` “ผู้รับปิดการแจ้งเตือนรอบทบทวนในหน้าบัญชี” | ผู้ใช้ปิดตัวเลือกนี้เอง (เปิดได้ที่หน้า “บัญชี”) |
| cron ไม่ทำงาน / `/api/cron/review-rounds` ตอบ 503 | ยังไม่ตั้ง `CRON_SECRET` บน Vercel หรือยังไม่ redeploy (ตอบ 401 = secret ไม่ตรง) |
| กด “ดูคำขอ” แล้วขึ้นหน้าเว็บให้ล็อกอิน | ยังไม่ใส่ `NEXT_PUBLIC_LIFF_ID` (ระบบจะเปิดเว็บตรงแทน — ล็อกอินแล้วกลับมาที่คำขอเดิม) |
| LIFF ขึ้น “ไม่มี ID token” | LIFF app ยังไม่ติ๊ก scope **openid** |
| ล็อกอินแล้วขึ้น 400/“invalid client” | Channel ID/secret สลับกับของ Messaging API channel |

## Rich menu (เมนู 6 ช่องใต้แชท)

ผู้ใช้กดเมนูใต้แชท OA เพื่อเข้าเว็บได้ทุกเมื่อ ไม่ต้องรอข้อความแจ้งเตือน ทำหลังขั้น 1–3 (ต้องมี LIFF ID และ channel access token แล้ว)

| ช่อง (ซ้าย→ขวา บน→ล่าง) | กดแล้ว | หน้าเว็บ |
|---|---|---|
| ทบทวนรอบนี้ | `https://liff.line.me/<LIFF ID>/review` | `/review` |
| คำขอถึงฉัน | `https://liff.line.me/<LIFF ID>/requests` | `/requests` |
| ของฉัน | `https://liff.line.me/<LIFF ID>/mine` | `/mine` |
| เปิดเว็บเต็ม | `https://liff.line.me/<LIFF ID>/` | `/` (หน้าหลัก) |
| ตั้งค่าแจ้งเตือน | `https://liff.line.me/<LIFF ID>/account` | `/account` (หน้า “บัญชี” ส่วน “แจ้งเตือนทาง LINE เมื่อ”) |
| ติดต่อผู้ดูแล | ส่งข้อความ `ติดต่อผู้ดูแล` เข้าแชท | บอทตอบ “ติดต่อผู้ดูแลระบบ งานไอที ห้อง 213” (webhook) |

ลิงก์ LIFF เปิดหน้าเว็บในแอป LINE และเข้าสู่ระบบให้อัตโนมัติ (LINE เปิด `https://<โดเมน>/liff/...` แล้วหน้านั้นพาไปหน้าตามตาราง)
ชื่อช่อง ลิงก์ และพื้นที่กดอยู่ที่ `src/lib/line/rich-menu.ts` รูปอยู่ที่ `scripts/rich-menu/rich-menu.png` (2500×1686 px)

### สร้างด้วยสคริปต์ (แนะนำ)

1. ใส่ค่าใน `.env.local` บนเครื่องตัวเอง (ไฟล์นี้ไม่ขึ้น Git) หรือพิมพ์นำหน้าคำสั่ง

```bash
NEXT_PUBLIC_LIFF_ID=1234567890-AbCdEfGh
LINE_MESSAGING_CHANNEL_ACCESS_TOKEN=<token จากขั้น 1.4>
```

2. ตรวจก่อนโดยยังไม่ติดต่อ LINE ดูว่าลิงก์ทุกช่องมี LIFF ID ที่ถูกต้อง

```bash
npm run line:rich-menu -- --dry-run
```

3. สร้างจริง

```bash
npm run line:rich-menu
```

สคริปต์ทำตามลำดับ: ตรวจเมนูกับ LINE → สร้างเมนู → อัปโหลดรูป → ตั้งเป็นเมนูเริ่มต้นของทุกคน → ลบเมนูเวอร์ชันเก่าที่สคริปต์เคยสร้าง (ชื่อ `asset-tracker-main`) จบแล้วพิมพ์ `richMenuId` ของเมนูใหม่
ถ้าขั้นไหนไม่สำเร็จจะแสดงขั้นนั้น HTTP status และข้อความจาก LINE แล้วลบเมนูที่สร้างค้างไว้ เมนูเดิมยังใช้ได้ตามเดิม (สคริปต์ไม่พิมพ์ token ออกมา)

**ตรวจผล:**
- เปิดแชท OA ในแอป LINE บนมือถือ → มีแถบ “เมนู” ใต้ช่องพิมพ์ กดแล้วเห็นรูป 6 ช่อง (ถ้ายังไม่ขึ้น ออกจากห้องแชทแล้วเข้าใหม่ อาจใช้เวลาสักครู่)
- กด “คำขอถึงฉัน” → เปิดหน้าต่างในแอป LINE → เข้าสู่ระบบอัตโนมัติ → หน้า “คำขอ” ทำแบบเดียวกันกับช่องอื่นตามตาราง
- กด “ติดต่อผู้ดูแล” → ในแชทมีข้อความ “ติดต่อผู้ดูแล” จากเรา แล้วบอทตอบ “ติดต่อผู้ดูแลระบบ งานไอที ห้อง 213” (ถ้าไม่ตอบ ตรวจ Webhook ในขั้น 1.3–1.5)

**เปลี่ยนเมนูภายหลัง:** แก้ชื่อ/ลิงก์ใน `src/lib/line/rich-menu.ts` ถ้าข้อความในรูปเปลี่ยนให้วาดรูปใหม่ด้วย `npm run line:rich-menu:image` (ใช้ Chromium ของ Playwright ถ้าเครื่องยังไม่มี: `npm i --no-save playwright` แล้ว `npx playwright install chromium`) จากนั้นรัน `npm run line:rich-menu` ซ้ำ LINE แก้รูปของเมนูเดิมไม่ได้ สคริปต์จึงสร้างเมนูใหม่ทุกครั้งแล้วลบของเก่าให้ (รันซ้ำได้ แต่ LINE จำกัดการสร้าง/ลบเมนูไว้ชั่วโมงละ 100 ครั้ง) ถ้าเปลี่ยน LIFF ID ต้องรันใหม่เช่นกัน

| อาการ | สาเหตุ / วิธีแก้ |
|---|---|
| `LIFF ID ไม่ถูกต้อง` | ใส่ URL เต็มหรือค่าผิด ให้ใช้เฉพาะ LIFF ID เช่น `1234567890-AbCdEfGh` |
| `HTTP 401` | token ผิด หมดอายุ หรือเป็นของ LINE Login channel ต้องใช้ token ของ Messaging API channel |
| `HTTP 429` | สร้าง/ลบเมนูเกินชั่วโมงละ 100 ครั้ง รอแล้วรันใหม่ |
| กดช่องแล้วขึ้นหน้าเข้าสู่ระบบบนเว็บ | ยังไม่ใส่ `NEXT_PUBLIC_LIFF_ID` บน Vercel หรือยังไม่ redeploy |
| เมนูไม่เปลี่ยนตามที่ตั้งใน OA Manager | เมนูเริ่มต้นที่ตั้งผ่าน Messaging API มาก่อนเมนูจาก OA Manager ให้ใช้วิธีใดวิธีหนึ่ง |

### ทางเลือก: สร้างเองใน OA Manager

ใช้เมื่อไม่ต้องการรันสคริปต์ (ไม่ต้องใช้ token) แต่ต้องตั้งเองทุกครั้งที่เปลี่ยน

1. **เข้าเมนู:** <https://manager.line.biz> → เลือก OA → **Chat screen → Rich menus → Create**
2. ตั้งชื่อ ช่วงเวลาแสดง (เช่น ตั้งแต่วันนี้ ไม่มีวันสิ้นสุด) Menu bar label = **Custom text** `เมนู` และ Default behavior = **Shown**
3. **Template → Large** แบบ 6 ช่อง (3×2) → **Image → Upload image** เลือกไฟล์ `scripts/rich-menu/rich-menu.png` จาก repo
4. ตั้ง Action ของช่อง A–F ตามลำดับในรูป (A–C แถวบน D–F แถวล่าง): ช่อง A–E เลือก **Link** แล้วใส่ลิงก์ตามตารางด้านบน (แทน `<LIFF ID>` ด้วยค่าจริง) ช่อง F เลือก **Text** แล้วใส่ `ติดต่อผู้ดูแล`
5. **Save** แล้วตรวจผลแบบเดียวกับข้างบน

ถ้าเคยรันสคริปต์ไว้แล้ว เมนูจากสคริปต์จะแสดงแทนเมนูจาก OA Manager ให้ยกเลิกเมนูเริ่มต้นที่ตั้งผ่าน API ก่อน (คำสั่งนี้ไม่ลบเมนู แค่เลิกใช้เป็นค่าเริ่มต้น)

```bash
curl -X DELETE https://api.line.me/v2/bot/user/all/richmenu -H "Authorization: Bearer <token>"
```
