# ระบบติดตามครุภัณฑ์ (สาขาวิชาวิทยาการคอมพิวเตอร์ มธ.)

เว็บแอปจัดการครุภัณฑ์ที่ใช้ได้ทั้งมือถือ (อุปกรณ์หลัก) และคอมพิวเตอร์ พัฒนาจากดีไซน์ “ระบบติดตามครุภัณฑ์ — ตัวจริง” (Design canvas บน claude.ai)
เข้าสู่ระบบด้วย LINE (LINE Login บนเว็บ / LIFF ในแอป LINE) และแจ้งเตือนคำขอส่งต่อครุภัณฑ์ผ่าน LINE Official Account

- **Stack:** Next.js 16 (App Router) + TypeScript, PostgreSQL + Drizzle ORM (migration เป็นไฟล์ SQL ใน `drizzle/`), Vitest
- **ฐานข้อมูลกลาง:** ทุกบัญชีอ่าน/เขียนข้อมูลชุดเดียวกัน ทุกหน้าอ่านจากฐานข้อมูลสดทุกครั้ง (ไม่ cache)
- **คู่มือ LINE:** [LINE_SETUP.md](LINE_SETUP.md)

---

## 1. รันในเครื่อง

ต้องมี Node.js 20.12 ขึ้นไป (ทดสอบกับ 24) และ Docker Desktop

```bash
npm ci
```

```bash
cp .env.example .env.local
```

แก้ `.env.local` ให้ `SESSION_SECRET` เป็นค่าสุ่มยาว ≥ 32 ตัว (ค่า LINE เว้นว่างได้ระหว่างพัฒนา)

```bash
npm run db:up
```

```bash
npm run db:migrate
```

```bash
npm run db:seed
```

```bash
npm run dev
```

เปิด <http://localhost:3000> → หน้าเข้าสู่ระบบจะมีกล่อง **“ผู้ใช้ตัวอย่าง (เฉพาะ development)”** ให้กดเข้าเป็นใครก็ได้

| คำสั่ง | ทำอะไร |
|---|---|
| `npm run db:up` | เปิด PostgreSQL 17 ใน Docker (พอร์ต 5433, มีฐาน `asset_tracker` และ `asset_tracker_test`) |
| `npm run db:migrate` | สร้าง/อัปเดตตารางตาม `drizzle/*.sql` (ใช้ `DATABASE_URL`) |
| `npm run db:seed` | **ล้าง**แล้วใส่ข้อมูลตัวอย่างใหม่ (ปฏิเสธถ้า `DATABASE_URL` ไม่ใช่ localhost เว้นแต่ใส่ `SEED_CONFIRM=yes`) |
| `npm run db:generate` | สร้างไฟล์ migration ใหม่หลังแก้ `src/db/schema.ts` |
| `npm run make-admin -- <username>` | ตั้งผู้ดูแลระบบคนแรก (bootstrap): ตั้งผู้ใช้ที่มีอยู่เป็น admin หรือสร้างใหม่ด้วย `--name "ชื่อ-นามสกุล"` (ดูตัวเลือกในหัวไฟล์ `scripts/make-admin.ts`) |
| `npm run demo-reset` / `-- --all` | รีเซ็ตเป็นข้อมูลเดโม (ชั้น 1 ห้องส่วนกลาง 3 ห้อง, ชั้น 2 ห้องพักอาจารย์ 7 ห้อง, user1-user8 ถือคนละ 6-10 ชิ้น, user1 = ผู้ดูแลระบบ) `--all` ล้างผู้ใช้ด้วยและออกรหัส LINE ให้ user1 ฐานข้อมูลจริงต้องใส่ `SEED_CONFIRM=yes` ในเว็บใช้ปุ่ม ผู้ดูแลระบบ > รีเซ็ตข้อมูลเดโม (ผู้ใช้ยังผูก LINE เดิม) ปิดด้วย `DEMO_RESET=off` (`src/services/demo-data.ts`) |
| `npm run link-code -- <username>` | ออกรหัสเชื่อมบัญชี LINE แบบใช้ครั้งเดียว (อายุ 7 วัน) ทางเลือกแทนปุ่มในหน้า `/admin/users` |
| `npm run line:rich-menu -- --dry-run` | ตรวจ Rich menu ของ LINE OA โดยไม่ติดต่อ LINE (ไม่ใส่ `--dry-run` = สร้างจริง ดู [LINE_SETUP.md](LINE_SETUP.md)) |
| `npm run line:rich-menu:image` | วาดรูป Rich menu ใหม่ (ต้องมี Playwright) |
| `npm run lint` / `npm run typecheck` / `npm test` | ตรวจโค้ด / ตรวจชนิด / รัน automated tests (ใช้ `DATABASE_URL_TEST`) |
| `npm run build` | production build (Vercel เรียกเอง) |

> ข้อมูลตัวอย่างเป็นชื่อสมมติทั้งหมด (ดีไซน์ระบุว่าชื่อบุคลากรและเลขห้องจริงต้องได้รับอนุญาตก่อนเผยแพร่)

## 2. ทดสอบขั้นตอนส่งต่อด้วยผู้ใช้ A / B

| | ชื่อผู้ใช้ | ชื่อ |
|---|---|---|
| **A** | `aree.s` | คุณอารีย์ สุขใจ (รับผิดชอบ 12 ชิ้น) |
| **B** | `boonmee.k` | คุณบุญมี กล้าหาญ |
| อื่น ๆ | `kanda.w` (ผู้ดูแลระบบ เข้าหน้า `/admin` ได้), `somsak.m` (ยังไม่เชื่อม LINE), `theerapong.r` (อีกสาขา ใช้ทดสอบสิทธิ์) | |

1. **ย้ายห้อง** — เข้าเป็น A → ของฉัน → เลือกครุภัณฑ์ → “ย้าย / ส่งต่อ” → แท็บ “ย้ายห้อง” → เลือกห้อง + เหตุผล → “ตรวจสอบแล้วย้าย” → “ยืนยันย้ายห้อง” → รีเฟรชหน้ารายละเอียด: ห้องเปลี่ยน ผู้ดูแลยังเป็น A ประวัติมีผู้ทำรายการ ห้องเดิม ห้องใหม่ วันที่ เหตุผล
2. **ส่งต่อแล้ว B รับ** — A เลือกแท็บ “ส่งต่อ” (หรือ “ทั้งสองอย่าง”) → เลือกคุณบุญมี → ส่งคำขอ (สถานะ “รอตอบรับ” A ยังเป็นผู้ดูแล)
   → เปิด <http://localhost:3000/dev/line-outbox> ดูข้อความ LINE ที่ระบบสร้าง + ผลการส่งที่บันทึกจริง แล้วกด “ดูคำขอ” (จำลองการกดปุ่มในแชท)
   → ถ้ายังไม่ล็อกอิน ระบบพาไปหน้าเข้าสู่ระบบแล้วกลับมาที่คำขอเดิม → เข้าเป็น B → “รับเครื่องนี้” → รีเฟรช “ของฉัน” ของ B (มีชิ้นนี้) และของ A (หายไป)
3. **ส่งต่อแล้ว B ปฏิเสธ** — ทำแบบข้อ 2 แต่ B กด “ไม่รับ” เลือกเหตุผล → รีเฟรช: ชิ้นนั้นยังอยู่กับ A ห้องเดิม ประวัติบันทึกการปฏิเสธพร้อมเหตุผล

สลับผู้ใช้: หน้า “บัญชี” → ออกจากระบบ → เลือกผู้ใช้ตัวอย่างใหม่ (ปุ่มนี้และ `/api/dev/login`, `/dev/line-outbox` ใช้ได้เฉพาะ `npm run dev`; production ตอบ 404)

## 3. กฎของระบบ (ตรวจที่ server ทุกครั้ง)

- **เห็นอะไรได้:** ผู้ดูแลระบบ (`role=admin`) เห็นทุกสาขา, บุคลากรเห็นครุภัณฑ์ในห้องของสาขาตัวเอง และชิ้นที่ตนรับผิดชอบ — “ครุภัณฑ์ของฉัน” = เฉพาะชิ้นที่ `custodian_id` เป็นผู้ใช้ปัจจุบัน
- **ย้ายห้อง:** เฉพาะผู้รับผิดชอบ มีผลทันทีหลังยืนยัน ผู้รับผิดชอบคงเดิม บันทึก `asset_events(kind=room_moved)`
- **ส่งต่อ:** เฉพาะผู้รับผิดชอบ ส่งให้คนในสาขาเดียวกัน สร้าง `transfer_requests(status=pending)`; ระหว่างรอ ผู้ดูแลและห้องไม่เปลี่ยน; ต่อชิ้นมีคำขอรอได้ครั้งละหนึ่ง (partial unique index) ต้องยกเลิกก่อนทำรายการใหม่
- **ตอบคำขอ:** เฉพาะผู้รับที่ระบุ — รับ = เปลี่ยนผู้รับผิดชอบ (+ ห้องถ้าขอไว้), ปฏิเสธ = คงเดิม บันทึกเหตุผล; คำขอที่ตอบแล้วตอบซ้ำไม่ได้
- **กดซ้ำไม่ซ้ำ:** ฟอร์มส่ง `idempotencyKey` ทุกครั้ง + ล็อกแถว (`SELECT … FOR UPDATE`) + unique index บน `asset_events(request_id, kind)` และ `notifications(request_id, kind, recipient_id)`
- **หน้าแอดมิน (`/admin/**`, `/api/admin/**`):** เฉพาะ `role=admin` ที่ยังใช้งานอยู่ ตรวจทุกหน้า (`requireAdmin()` บุคลากรได้ 404) ทุก API (`requireApiAdmin()` ได้ 401/403) และใน service ซ้ำอีกชั้น (`assertAdmin()`)
  - ไม่ลบผู้ใช้ ใช้ปิดการใช้งาน (`active=false`) แทน ปิดแล้วลบ session ทุกอุปกรณ์และยกเลิกรหัสเชื่อมบัญชีที่ค้าง เปิดกลับได้
  - ต้องมีผู้ดูแลระบบที่ใช้งานอยู่อย่างน้อย 1 คน (ล็อกแถวผู้ดูแลระบบทั้งหมดก่อนตรวจ คำขอพร้อมกันจึงผ่านไม่ได้ทั้งคู่) และผู้ดูแลระบบเปลี่ยนบทบาท/ปิดการใช้งาน/ยกเลิก LINE ของตัวเองจากหน้าแอดมินไม่ได้
  - รหัสเชื่อมบัญชีแสดงครั้งเดียว เก็บเฉพาะ SHA-256 อายุ 7 วัน ออกใหม่แล้วรหัสเดิมใช้ไม่ได้ ผู้ใช้ที่ปิดการใช้งานออกรหัสไม่ได้
  - ยกเลิกการเชื่อม LINE ของผู้ใช้คนอื่น (เช่นผูกผิดคน) จะลบ session ของผู้ใช้นั้นด้วย
  - ทุกการเปลี่ยนแปลงบันทึกใน `admin_audit_log` (ใคร ทำอะไร กับใคร/อะไร เมื่อไร ค่าก่อน/หลัง) ใน transaction เดียวกัน ไม่บันทึกตัวรหัสเชื่อมบัญชี สคริปต์บันทึกด้วย `actor_id = null`
- **รอบทบทวน (`/admin/rounds`):** ผู้ดูแลระบบเพิ่ม/แก้ไขรอบ (ชื่อ, เริ่ม, ปิดรอบ) ช่องวันเวลาเป็นเวลาไทยเสมอ (`src/lib/bangkok-time.ts`)
  - ช่วงเวลาแบบครึ่งเปิด `[starts_at, ends_at)` คือเปิดตั้งแต่เวลาเริ่มและปิดเมื่อถึงเวลาปิดรอบ (`getActiveRound`) รอบต่อกันพอดีได้แต่ซ้อนกันไม่ได้ กันด้วย exclusion constraint `review_rounds_no_overlap` ในฐานข้อมูล (คำขอพร้อมกันผ่านได้รอบเดียว) และตรวจก่อนเพื่อบอกชื่อรอบที่ชน (409)
  - รอบที่เริ่มแล้วหรือมีผลทบทวนแล้ว เปลี่ยนวันเริ่มไม่ได้ (ผลทบทวนและแจ้งเตือนผูกกับรอบแล้ว) แก้ชื่อและเวลาปิดรอบได้ (ขยายหรือปิดก่อนกำหนด) แต่ปิดก่อนผลทบทวนล่าสุดไม่ได้ ลบได้เฉพาะรอบที่ยังไม่เริ่มและยังไม่มีผลทบทวน/แจ้งเตือน
  - ครุภัณฑ์ที่ต้องทบทวนกำหนดที่เดียวใน `reviewableAssets()` (`src/services/rounds.ts`) คือชิ้นที่ยังไม่จำหน่ายออก (`disposed_at is null`) ใช้ทั้งนับความคืบหน้า (ทั้งหมด / ตามผู้รับผิดชอบ / ตามห้อง ตามผู้รับผิดชอบและห้องปัจจุบัน) และเลือกผู้รับแจ้งเตือน
  - แจ้งเตือนเปิดรอบส่งถึงผู้ใช้ที่ใช้งานอยู่ซึ่งรับผิดชอบครุภัณฑ์ที่ต้องทบทวน เตือนก่อนปิด (เหลือไม่เกิน 7 วัน) เฉพาะคนที่ยังไม่ครบ ข้ามคนที่ยังไม่เชื่อม LINE หรือปิด `notify_review` หนึ่งแถว `notifications` ต่อ (รอบ, ประเภท, ผู้รับ) กดซ้ำ/cron ซ้ำไม่ส่งซ้ำคนที่ได้รับแล้ว ส่งพร้อมกันครั้งละ 5 คน
  - ส่งเมื่อผู้ดูแลระบบกดปุ่มในหน้ารอบ (เฉพาะรอบที่เปิดอยู่) หรืองานรายวัน `GET /api/cron/review-rounds` (Vercel Cron 01:00 UTC = 08:00 น. ต้องตั้ง `CRON_SECRET`) รอบที่ตั้งเวลาเริ่มย้อนหลังหรือเริ่มระหว่างวันจะถูกแจ้งเมื่อกดปุ่มหรือเมื่อ cron รันครั้งถัดไป
- **ห้อง (`/admin/rooms`):** ผู้ดูแลระบบเพิ่ม/แก้ไขรหัสห้อง ชื่อ และสาขา รหัสห้องซ้ำในสาขาเดียวกันได้ 409
  - ไม่ลบห้อง ใช้ปิดการใช้งาน (`rooms.active=false`) แทน ปิดได้เมื่อไม่มีครุภัณฑ์ที่ยังไม่จำหน่ายอยู่ในห้อง และไม่มีคำขอส่งต่อที่รอตอบรับซึ่งย้ายเข้าห้องนี้ เปิดกลับได้
  - ห้องที่ปิดแล้วเลือกเป็นปลายทางไม่ได้ทุกที่ (ตัวเลือกห้องของผู้ใช้ `listRoomsForUser`, ย้ายห้อง, ส่งต่อพร้อมย้ายห้อง, รับคำขอ, เพิ่มครุภัณฑ์, นำเข้า CSV และฟอร์มแอดมิน) ตรวจใน `lockActiveRoom()` ของ `src/services/commands.ts` ซึ่งล็อกแถวห้องแบบ `FOR SHARE` ส่วนการปิดห้องล็อกแบบ `FOR UPDATE` คำขอที่เกิดพร้อมกันจึงไม่หลุด ประวัติเดิมยังแสดงห้องที่ปิดแล้วได้ตามปกติ
- **ประเภทครุภัณฑ์ (`/admin/asset-types`):** key เป็น `a-z 0-9 -` ตั้งได้ครั้งเดียวตอนเพิ่ม แก้ได้เฉพาะชื่อและลำดับ ลบได้เฉพาะประเภทที่ยังไม่มีครุภัณฑ์ใช้ (รวมชิ้นที่จำหน่ายแล้ว) ประเภทที่ไม่มีรูปใน `public/types/` ใช้รูปกลาง `generic` ทั้งบนเว็บและใน Flex Message (`src/lib/type-images.ts`)
- **ครุภัณฑ์ (`/admin/assets`):** เพิ่มครุภัณฑ์ (รหัสตัดช่องว่างหัวท้าย รหัสซ้ำได้ 409 ห้องและผู้รับผิดชอบต้องใช้งานอยู่) บันทึก `asset_events(kind=created)` แก้รหัส ชื่อ ประเภท ได้ และบันทึกค่าก่อน/หลังใน `admin_audit_log`
  - ผู้ดูแลระบบย้ายห้องหรือเปลี่ยนผู้รับผิดชอบได้โดยตรง ต้องใส่เหตุผล บันทึก `asset_events(kind=room_moved)` หรือ `asset_events(kind=custodian_changed)` ทำไม่ได้ระหว่างมีคำขอส่งต่อรอตอบรับ (ยกเลิกคำขอนั้นจากหน้าครุภัณฑ์ได้ก่อน) การเปลี่ยนผู้รับผิดชอบโดยผู้ดูแลระบบไม่ส่ง LINE
  - จำหน่ายออก: ใส่เหตุผล บันทึก `disposed_at`, `disposed_reason`, `disposed_by` และ `asset_events(kind=disposed)` ทำไม่ได้ระหว่างมีคำขอส่งต่อรอตอบรับ จำหน่ายแล้วย้อนกลับไม่ได้และแก้ไขไม่ได้
  - ชิ้นที่จำหน่ายแล้วไม่อยู่ในรายการปกติ (ค้นหา ของฉัน หน้าหลัก ทบทวน จำนวนในห้องและของผู้ใช้ ความคืบหน้ารอบทบทวน) ย้ายห้อง ส่งต่อ รับคำขอ และทบทวนไม่ได้ (ตรวจใน `commands.ts` ด้วย) แต่หน้ารายละเอียดและประวัติยังเปิดได้ พร้อมป้าย “จำหน่ายออกแล้ว” ในหน้าแอดมินดูได้ด้วยตัวกรอง “จำหน่ายแล้ว”
  - นำเข้า CSV (`/admin/assets/import`): คอลัมน์ รหัส ชื่อ ประเภท (key หรือชื่อ) รหัสห้อง สาขา ชื่อผู้ใช้ผู้รับผิดชอบ ดาวน์โหลดแม่แบบได้ ตรวจทุกแถวก่อนแล้วแสดงข้อผิดพลาดภาษาไทยรายแถว บันทึกแบบทั้งหมดหรือไม่บันทึกเลยใน transaction เดียว ครั้งละไม่เกิน 1000 แถว เขียน `asset_events(kind=created)` ทุกชิ้นและบันทึกแอดมินหนึ่งรายการ
- **LINE ส่งไม่สำเร็จ:** คำขอยังอยู่ ผู้รับเปิดจากเมนู “คำขอ” บนเว็บได้ ผลจริงเก็บใน `notifications` (`sent` / `failed` + HTTP status + ข้อความ error / `skipped` + เหตุผล) ผู้ส่งกด “ส่งแจ้งเตือนอีกครั้ง” ได้ (ใช้ `X-Line-Retry-Key` เดิม)

## 4. โครงสร้างและการจับคู่กับดีไซน์

| ดีไซน์ | Route | ไฟล์ |
|---|---|---|
| 01 เข้าสู่ระบบ | `/login` | `src/app/login/` |
| 02 หน้าหลัก | `/` | `src/app/(main)/(tabs)/page.tsx` |
| 03 ค้นหาครุภัณฑ์ | `/assets` | `src/app/(main)/(tabs)/assets/` |
| 04 ของฉัน | `/mine` | `src/app/(main)/(tabs)/mine/` |
| 05 รายละเอียด + ประวัติ | `/assets/[id]` | `src/app/(main)/assets/[id]/page.tsx` |
| 06 ทบทวนทีละเครื่อง | `/review` | `src/app/(main)/review/` |
| 07–10 ย้าย/ส่งต่อ, เลือกคน, เลือกห้อง, ตรวจสอบก่อนส่ง | `/assets/[id]/manage` | `.../manage/ManageFlow.tsx` |
| 11 คำขอ / 12 ตอบคำขอ | `/requests`, `/requests/[id]` | `src/app/(main)/(tabs)/requests/`, `src/app/(main)/requests/[id]/` |
| 13 บัญชี | `/account` | `src/app/(main)/(tabs)/account/` |
| ผู้ดูแลระบบ (ไม่มีในดีไซน์) | `/admin` | `src/app/(main)/admin/page.tsx` |
| ผู้ใช้: รายชื่อ, เพิ่ม, รายละเอียด/แก้ไข | `/admin/users`, `/admin/users/new`, `/admin/users/[id]` | `src/app/(main)/admin/users/` |
| รอบทบทวน: รายการ, เพิ่ม, ความคืบหน้า + แจ้งเตือน, แก้ไข | `/admin/rounds`, `/admin/rounds/new`, `/admin/rounds/[id]`, `/admin/rounds/[id]/edit` | `src/app/(main)/admin/rounds/` |
| ห้อง: รายการ, เพิ่ม, แก้ไข/ปิดการใช้งาน | `/admin/rooms`, `/admin/rooms/new`, `/admin/rooms/[id]` | `src/app/(main)/admin/rooms/` |
| ประเภทครุภัณฑ์: รายการ เพิ่ม แก้ไข ลบ ในหน้าเดียว | `/admin/asset-types` | `src/app/(main)/admin/asset-types/` |
| ครุภัณฑ์: ค้นหา/กรอง, เพิ่ม, แก้ไข ย้าย เปลี่ยนผู้รับผิดชอบ จำหน่าย, นำเข้า CSV | `/admin/assets`, `/admin/assets/new`, `/admin/assets/[id]`, `/admin/assets/import` | `src/app/(main)/admin/assets/` |
| W1 เชื่อมบัญชี | `/link` | `src/app/link/` |
| จุดเข้า LIFF | `/liff/...` | `src/app/liff/[[...path]]/` |
| L2/L3 ข้อความในแชท, แจ้งเปิดรอบ/เตือนก่อนปิดรอบทบทวน | Flex Message | `src/lib/line/flex.ts` |

- ชั้นข้อมูล: `src/db/schema.ts` (ตาราง), `src/services/commands.ts` (เขียน + ตรวจสิทธิ์), `src/services/queries.ts` (อ่าน), `src/services/notify.ts` (ส่ง LINE + บันทึกผล), `src/services/admin.ts` (จัดการผู้ใช้), `src/services/rounds.ts` (รอบทบทวน + ความคืบหน้า), `src/services/round-notify.ts` (แจ้งเตือนรอบทบทวน + งานรายวัน), `src/services/admin-rooms.ts` (ห้อง + ประเภทครุภัณฑ์), `src/services/admin-assets.ts` (ครุภัณฑ์ฝั่งแอดมิน), `src/services/admin-import.ts` + `src/lib/csv.ts` (นำเข้า CSV), `src/services/audit.ts` (บันทึกแอดมิน `logAdminAction()` / `listAdminLog()`)
- API: `src/app/api/**/route.ts` — `POST /api/assets/[id]/move`, `POST /api/transfers`, `POST /api/transfers/[id]/{accept,reject,cancel,notify}`, `POST /api/reviews`, `/api/auth/*`, `POST /api/line/webhook`, `POST /api/admin/users`, `POST /api/admin/users/[id]` (แก้ไข/บทบาท), `POST /api/admin/users/[id]/{active,link-code,unlink-line}`, `POST /api/admin/rounds`, `POST /api/admin/rounds/[id]` (แก้ไข), `POST /api/admin/rounds/[id]/{notify,delete}`, `GET /api/cron/review-rounds` (Vercel Cron), `POST /api/admin/rooms`, `POST /api/admin/rooms/[id]` (แก้ไข), `POST /api/admin/rooms/[id]/active`, `POST /api/admin/asset-types`, `POST /api/admin/asset-types/[key]` (แก้ไข), `POST /api/admin/asset-types/[key]/delete`, `POST /api/admin/assets`, `POST /api/admin/assets/[id]` (แก้ไข), `POST /api/admin/assets/[id]/{move,reassign,cancel-transfer,dispose}`, `POST /api/admin/assets/import` (ตรวจ/บันทึก), `GET /api/admin/assets/import/template`
- หน้าแอดมินส่วนใหม่: เพิ่มหน้าใต้ `src/app/(main)/admin/` เรียก `requireAdmin()` ทุกหน้า, API เรียก `requireApiAdmin()`, service เรียก `assertAdmin()` และ `logAdminAction(tx, actor, action, target, details)` ใน transaction เดียวกัน แล้วเพิ่มเมนูใน `sections` ของ `/admin` และป้ายการกระทำใน `ADMIN_ACTION_LABELS` (แสดงบันทึกด้วย `src/components/AuditList.tsx`)
- มือถือ: เลย์เอาต์ตามดีไซน์ 390px, เมนูล่าง, แถบปุ่มยืนยันติดล่างและขยับขึ้นเหนือคีย์บอร์ด (`KeyboardInset` + `interactive-widget=resizes-content`)
- คอม (≥1024px): เมนูด้านข้าง, ตารางหลายคอลัมน์ในหน้าครุภัณฑ์ทั้งหมด, รายละเอียดคู่ประวัติ, คำขอ “ถึงฉัน/ที่ฉันส่ง” คู่กัน, ตัวเลือกคน/ห้องเป็นกล่องกลางจอ

## 5. สิ่งที่เปลี่ยนจากดีไซน์ / ยังไม่ได้ทำ

- **เข้าสู่ระบบ:** ดีไซน์หน้า 01/W1 ใช้ชื่อผู้ใช้+รหัสผ่าน TU แต่ระบบนี้ไม่ได้เชื่อมระบบรหัสผ่านของมหาวิทยาลัย จึงใช้ LINE Login + **รหัสเชื่อมบัญชีแบบใช้ครั้งเดียว** ที่ผู้ดูแลระบบออกจากหน้า `/admin/users` (หรือ `npm run link-code`) แทนรหัสผ่าน ตั้งแต่ 16 ธ.ค. 2026 คนที่ล็อกอิน LINE ได้แต่ยังไม่มีบัญชี กด “เข้าใช้งานเลย” ที่หน้า `/link` เพื่อสร้างบัญชี staff ใหม่ได้ทันที ชื่อผู้ใช้ว่างตัวถัดไป (`user1`, `user2`, …) ถ้ามีบัญชีทดลองที่เตรียมไว้ (`npm run demo-slots` สร้าง user1-user6 ยังไม่ผูก LINE ถือของ 4,2,5,3,6,1 ชิ้น) จะได้บัญชีว่างเลขน้อยสุดพร้อมของที่ถืออยู่ ไม่งั้นสร้างบัญชีใหม่ ชื่อที่แสดงใช้ชื่อ LINE และได้ครุภัณฑ์ตัวอย่างใหม่ 3 ชิ้น (`DEMO-<ชื่อผู้ใช้>-1..3` โน้ตบุ๊ก/จอ/เก้าอี้ ในห้องแรกของสาขา) ไว้ทดลองส่งต่อ (`src/services/self-signup.ts`, บันทึก audit `user.self_signup`) ปิดได้ด้วย env `LINE_SELF_SIGNUP=off` ใครล็อกอินได้ยังขึ้นกับ LINE Login channel (ถ้า Developing เฉพาะคนในแท็บ Roles) (ถ้าภายหลังได้ TU SSO ให้แทนที่ `src/services/account.ts#linkWithCode`)
- หน้าต่าง LINE W2–W4 ใช้หน้าเว็บเดียวกัน (ปรับตามจอ) แทนหน้าแยก, ปุ่มในข้อความแจ้งเตือนใช้คำว่า “ดูคำขอ”
- ยังไม่มีหน้าจัดการสาขา (จัดการผ่านฐานข้อมูลหรือสคริปต์ `make-admin` สร้างสาขาแรกให้ถ้ายังไม่มี)
- **Rich menu:** เมนู 6 ช่องใต้แชท OA ตามดีไซน์ สร้างด้วย `npm run line:rich-menu` (ช่องและลิงก์อยู่ที่ `src/lib/line/rich-menu.ts` รูปที่ `scripts/rich-menu/rich-menu.png` ขั้นตอนใน [LINE_SETUP.md](LINE_SETUP.md) หัวข้อ Rich menu) ใช้รูปขนาด Large 2500×1686 แทนสัดส่วนเตี้ยในดีไซน์เพื่อให้ช่องกดง่ายและอัปโหลดใน OA Manager ได้ ส่วนเมนูสำหรับผู้ที่ยังไม่เชื่อมบัญชีในดีไซน์ (“เชื่อมบัญชีกับระบบ / ใช้ทำอะไร”) ยังไม่ได้ทำ ทุกคนเห็นเมนู 6 ช่องเดียวกัน (ผู้ที่ยังไม่เชื่อมบัญชีกดแล้วจะเข้าหน้าเชื่อมบัญชีก่อน)

---

## 6. ขั้นตอนที่เจ้าของโปรเจกต์ทำเอง: GitHub → Vercel → LINE

### 6.1 Push ขึ้น GitHub

ไฟล์ `.env*` (ยกเว้น `.env.example`), `node_modules/`, `.next/` ถูก `.gitignore` กันไว้แล้ว

```bash
git init
```

```bash
git add .
```

```bash
git status
```

ตรวจว่าไม่มี `.env.local` ในรายการ แล้ว

```bash
git commit -m "ระบบติดตามครุภัณฑ์: เวอร์ชันแรก"
```

สร้าง repository ว่างบน GitHub (ไม่ต้องติ๊ก README) แล้ว

```bash
git remote add origin https://github.com/<บัญชี>/<ชื่อ-repo>.git
```

```bash
git push -u origin main
```

(ถ้า branch ชื่อ `master` ให้ `git branch -M main` ก่อน push)

### 6.2 ฐานข้อมูลบน Vercel

1. Vercel → **Add New… → Project** → Import repo จาก GitHub → Framework = Next.js (ค่าเริ่มต้น Build Command `npm run build`) → ยังไม่ต้องกด Deploy ถ้ายังไม่มีฐานข้อมูล (หรือ Deploy ไปก่อนแล้วกลับมาตั้งค่า)
2. Project → **Storage → Create Database → Neon (Postgres)** → Connect to Project (ทุก Environment) — Vercel จะเติม `DATABASE_URL` ให้อัตโนมัติ
3. สร้างตารางในฐานข้อมูลจริงจากเครื่องตัวเอง (ใช้ connection string แบบ **unpooled** จากหน้า Neon/Storage):

```bash
DATABASE_URL="postgres://...unpooled..." npm run db:migrate
```

4. (ถ้าต้องการข้อมูลตัวอย่างไว้ลอง — จะ**ล้างข้อมูลเดิม**)

```bash
DATABASE_URL="postgres://...unpooled..." SEED_CONFIRM=yes npm run db:seed
```

> ตั้งแต่ 16 ธ.ค. 2026 `npm run build` บน Vercel **production** รัน migration ที่ยังไม่เคยรันให้เองก่อน build (`scripts/migrate-on-deploy.mjs` ใช้ `DATABASE_URL_UNPOOLED` ถ้ามี) ถ้า migration ล้มเหลว deploy จะล้มและเว็บยังเป็นเวอร์ชันเดิม ส่วน preview deploy ไม่แตะฐานข้อมูล ข้อ 3 ข้างบนจึงจำเป็นแค่ตอนตั้งฐานข้อมูลครั้งแรกหรืออยากรันเองก่อน deploy
>
> คำสั่งแบบ `DATABASE_URL="..." npm run ...` ใช้ได้ใน Git Bash / macOS / Linux — ถ้าใช้ PowerShell ให้พิมพ์ `$env:DATABASE_URL="postgres://..."` แล้วกด Enter ก่อน จากนั้นรัน `npm run db:migrate` (และ `$env:SEED_CONFIRM="yes"` สำหรับ seed)

### 6.3 Environment Variables บน Vercel

Project → **Settings → Environment Variables** (เลือก Production และ Preview):

| ชื่อ | ค่า | หมายเหตุ |
|---|---|---|
| `DATABASE_URL` | เติมให้แล้วจากข้อ 6.2 | server, ลับ |
| `SESSION_SECRET` | ค่าสุ่มใหม่ (ไม่ใช้ค่าเดียวกับเครื่อง) | server, ลับ |
| `APP_BASE_URL` | `https://<โปรเจกต์>.vercel.app` | server |
| `LINE_LOGIN_CHANNEL_ID` | จาก LINE Login channel | server |
| `LINE_LOGIN_CHANNEL_SECRET` | จาก LINE Login channel | server, ลับ |
| `NEXT_PUBLIC_LIFF_ID` | LIFF ID | public — ต้อง redeploy หลังแก้ |
| `LINE_MESSAGING_CHANNEL_ACCESS_TOKEN` | จาก Messaging API channel | server, ลับ |
| `LINE_MESSAGING_CHANNEL_SECRET` | จาก Messaging API channel | server, ลับ |
| `CRON_SECRET` | ค่าสุ่มใหม่ ≥ 32 ตัว (Production เท่านั้นก็พอ) | server, ลับ — เปิดงานแจ้งเตือนรอบทบทวนอัตโนมัติ (ดู 6.5) ไม่ตั้ง = ปิด |

สร้างค่าสุ่ม:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

### 6.4 Deploy และตั้งค่า LINE

1. Deploy (Deployments → Redeploy หลังใส่ env) → จด URL เช่น `https://asset-tracker.vercel.app`
2. ตั้งค่า LINE ตาม [LINE_SETUP.md](LINE_SETUP.md) โดยใช้ URL นั้น แล้ว Redeploy อีกครั้งหลังได้ `NEXT_PUBLIC_LIFF_ID`
3. ตั้งผู้ดูแลระบบคนแรก (ทำครั้งเดียว รันในเครื่องโดยชี้ฐานข้อมูลจริง) แทนชื่อผู้ใช้ TU และชื่อจริงของคุณ:

```bash
DATABASE_URL="postgres://...unpooled..." npm run make-admin -- <ชื่อผู้ใช้ TU> --name "คุณ<ชื่อ> <นามสกุล>" --position "<ตำแหน่ง>"
```

ถ้ามีผู้ใช้นั้นอยู่แล้ว (เช่น seed ไว้) ใส่แค่ชื่อผู้ใช้ สคริปต์จะตั้งเป็นผู้ดูแลระบบให้ ถ้ามีหลายสาขาให้ใส่ `--department "<ชื่อสาขา>"` ด้วย

4. ออกรหัสเชื่อมบัญชีให้ตัวเอง แล้วเข้าสู่ระบบด้วย LINE และกรอกรหัสที่หน้า “เชื่อม LINE กับบัญชีของคุณ”

```bash
DATABASE_URL="postgres://...unpooled..." npm run link-code -- <ชื่อผู้ใช้ TU>
```

5. หลังจากนั้นเพิ่มบุคลากรจริงและออกรหัสให้แต่ละคนจากหน้า **ผู้ดูแลระบบ → ผู้ใช้และการเชื่อม LINE** (`/admin/users`) ได้เลย ไม่ต้องใช้ `DATABASE_URL` ของ production อีก
6. ถ้าเคย `db:seed` ฐานข้อมูลจริงไว้ เมื่อมีผู้ใช้จริงแล้วให้ **ปิดการใช้งานผู้ใช้ตัวอย่าง** (`aree.s`, `boonmee.k`, `kanda.w` ฯลฯ) ที่หน้า `/admin/users` หรือล้างข้อมูลตัวอย่างออก และถ้า LINE ของใครผูกกับผู้ใช้ตัวอย่างอยู่ ให้กด “ยกเลิกการเชื่อม LINE” ของผู้ใช้ตัวอย่างนั้นก่อน แล้วออกรหัสให้บัญชีจริง

### 6.5 งานแจ้งเตือนรอบทบทวนอัตโนมัติ (Vercel Cron)

`vercel.json` ตั้งให้ Vercel เรียก `GET /api/cron/review-rounds` วันละครั้งเวลา `0 1 * * *` (UTC) = ประมาณ 08:00 น. เวลาไทย (แพ็กเกจ Hobby รันวันละครั้งได้ และอาจคลาดเคลื่อนภายในชั่วโมงนั้น) งานนี้แจ้งเปิดรอบที่เปิดอยู่ให้คนที่ยังไม่ได้รับ และเมื่อเหลือไม่เกิน 7 วันก่อนปิดรอบ จะเตือนคนที่ยังทบทวนไม่ครบ

1. สร้างค่าสุ่ม (คำสั่งเดียวกับ `SESSION_SECRET`) แล้วใส่เป็น `CRON_SECRET` ใน Project → Settings → Environment Variables (Production) → Redeploy
2. Vercel จะส่ง `Authorization: Bearer <CRON_SECRET>` ให้เอง ไม่ตั้ง = งานปิดอยู่ (ตอบ 503) secret ไม่ตรง = 401 ยังกดส่งจากหน้า `/admin/rounds/<id>` ได้เสมอ
3. **ตรวจผล:** Project → Settings → **Cron Jobs** ต้องเห็น `/api/cron/review-rounds` กด **Run** เพื่อลองทันที แล้วดูผลที่หน้ารอบ (หัวข้อ “ผลการส่งแจ้งเตือน” และ “บันทึกของรอบนี้” ซึ่งแสดงผู้ทำเป็น “ระบบอัตโนมัติ”) หรือเรียกเอง

```bash
curl -H "Authorization: Bearer <CRON_SECRET>" https://<โปรเจกต์>.vercel.app/api/cron/review-rounds
```
