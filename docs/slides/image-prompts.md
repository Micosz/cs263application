# ภาพที่ต้องเจนสำหรับสไลด์ปลายภาค

สไลด์ใช้ภาพเดิมจากกลางภาคให้อาจารย์จำได้ เจนเฉพาะจุดที่ต้องมีจอให้สไลด์อยู่ข้างใน จอทุกจอต้อง "เปิดอยู่แล้ว" ตั้งแต่เห็นภาพครั้งแรก ไม่ใช่ภาพโผล่ขึ้นมาตอนกดถัดไป

| รหัส | ภาพ | จอที่ต้องมี | ในจอจะเป็นอะไร | สถานะ |
|---|---|---|---|---|
| G1 | หน้าสำนักงานภาค (ฉากเปิด) | ทีวีแนวนอนบนขาตู้ทางซ้าย | หน้าปก | เจนแล้ว ใส่ในสไลด์แล้ว |
| G2 | โต๊ะคอมสองจอ (หน้าปก) | จอใหญ่ขวาบน และโน้ตบุ๊กซ้ายล่าง | โน้ตบุ๊ก = หน้า 1 (จอที่ซูมเข้าจริง)  จอใหญ่ = หน้า 2 (ตัวหลอก) | รอเจนรอบ 3 จากภาพจำลองที่ลบแขนเก้าอี้แล้ว ตอนนี้สไลด์วางแขนเก้าอี้ทับไว้ก่อน |
| G3 | ห้องแล็บ (หน้า 1) | ทีวีบนผนังซ้าย แทนรูปกรอบเดิม | จอดำ (ถ้าเปิดสไลด์ไว้จะเห็นชัดเกิน) หน้า 2 โผล่ตอนซูม จอโปรเจกเตอร์ใหญ่คือตัวหลอก | เจนแล้ว ใส่ในสไลด์แล้ว (`G3_generated.webp`) |

กติกาเดียวกันทุกภาพ
- จอในภาพที่เจนต้องเป็นจอดำ ไม่ต้องให้ AI วาดสไลด์ลงไป สไลด์จริงจะถูกวางลงในจอเอง และ AI มักทำตัวหนังสือในจอเละ
- ภาพ `*_mockup_with_*.png` มีไว้ดูว่าตอนนำเสนอจะออกมาแบบไหน แนบเป็นภาพที่สองตอนเจนได้
- เจนแล้วส่งไฟล์มา จะตัดเฉพาะส่วนที่เปลี่ยนไปวางบนภาพเดิม แล้ววัดมุมจอใหม่ใส่ใน `dive.quad` ของสไลด์นั้น

## G1 หน้าสำนักงานภาค (เสร็จแล้ว)

ใช้ภาพ `G1_generated.webp` แค่ส่วนจอทีวี วางบนภาพถ่ายเดิม ส่วนอื่นเป็นภาพเดิมทุกพิกเซล ภาพคอมกับ Excel ในแผงโต๊ะขวาวางทับไว้เป็นตัวหลอกตามแบบกลางภาค

ไฟล์: `G1_office_ref.jpg`, `G1_tv_mockup.png`, `G1_tv_mockup_with_slide.png`, `slide_cover.png`

## G2 โต๊ะคอมสองจอ (หน้าปก)

ระหว่างรอภาพ สไลด์ใช้ภาพเดิม แล้ววางแขนเก้าอี้ (`sd-arm`) ทับหน้าสไลด์ในจอใหญ่ไว้ก่อน

### ความต้องการของภาพ (ต้องครบทุกข้อ)

1. ภาพเดิมทุกอย่าง ลายเส้น สี มุมกล้อง ตำแหน่งและขนาดของทุกชิ้นเหมือนเดิม ให้อาจารย์จำได้
2. จอใหญ่ขวาบน: เห็นจอทั้งจอ ไม่มีอะไรบังเลยแม้แต่นิดเดียว จอสีดำเงา หันตรงเข้ากล้อง
3. โน้ตบุ๊กซ้ายล่าง: จอสีดำเงา หันเข้ากล้อง ไม่มีอะไรบัง
4. เก้าอี้ยังอยู่ที่เดิม แต่ **ไม่มีแขนเก้าอี้ฝั่งซ้าย** (ฝั่งที่ติดจอ) ส่วนไหนของเก้าอี้ก็ห้ามทับจอ
5. ไม่มีตัวหนังสือ โลโก้ หรือลายน้ำ

ทำไมรอบก่อนไม่ได้: สั่งให้ "ย้ายเก้าอี้" AI ย้ายน้อยไปทั้ง 2 รอบ รอบนี้เลยทำภาพจำลองที่ลบแขนเก้าอี้ให้แล้ว ให้ AI แค่เก็บรอยให้เนียน ซึ่ง AI ทำได้ดีกว่าการย้ายของ

### ไฟล์

- `G2_cover_mockup_no_arm.png` ภาพเดิมที่ลบแขนเก้าอี้ฝั่งซ้ายแล้ว จอทั้งสองทาดำ มีรอยปะสีเรียบตรงที่ลบ **แนบไฟล์นี้ตอนเจน**
- `G2_cover_ref.jpg` ภาพเดิม
- `G2_cover_mockup_with_slides.png` ตอนนำเสนอจะออกมาแบบนี้

### Prompt (แนบ `G2_cover_mockup_no_arm.png` แล้วสั่งแบบแก้ภาพ)

```
Edit the attached image. It is a 3D illustration where I have already removed the chair's left armrest and painted both screens black. Your job is only to clean it up so it looks natural. Keep the exact same style, cream background, camera angle, framing, and every object in exactly the same place and size: the large monitor at the upper right, the open laptop at the lower left, the green office chair, the projector, the phone with the green bell, the tag, the plants and the pencil cup. Rules: 1) The chair has no armrest on its left side, the side next to the monitor; do not add one back. 2) Nothing may overlap the large monitor: its whole frame and screen must be visible. 3) Both screens stay plain glossy black, facing the viewer. 4) Repair only the flat painted patches where the armrest was, so the monitor frame, the background and the chair seat look continuous. 5) No text, no logos, no watermark.
```

## G3 ห้องแล็บ (หน้า 1)

ปัญหาของภาพเดิม: จุดที่ซูมเข้าคือรูปกรอบแนวตั้งเล็กบนผนังซ้าย ใส่สไลด์ 16:9 แล้วเล็กมาก ภาพใหม่เปลี่ยนรูปนั้นเป็นจอแนวนอนเล็กบนผนัง ตอนนำเสนอทุกคนจะมองจอโปรเจกเตอร์ที่มีตัวเลขขึ้น แต่กล้องไปซูมจอเล็กบนผนังแทน

ไฟล์
- `G3_lab_ref.jpg` ภาพเดิม
- `G3_lab_mockup.png` ภาพเดิมที่วางจอดำแนวนอนบนผนังซ้ายแทนรูปกรอบ **แนบไฟล์นี้ตอนเจน**
- `G3_lab_mockup_with_slide.png` แบบที่มีหน้า 2 อยู่ในจอบนผนัง

Prompt (แนบ `G3_lab_mockup.png` แล้วสั่งแบบแก้ภาพ)

```
Edit the attached photo. It is a real photo of a computer lab with a rough paste-in of a small black wall display on the left wall, between the plant and the projector screen. Make that display look real: a small landscape 16:9 wall-mounted monitor with a thin dark bezel and a glossy black screen facing the camera, real shadow on the wall, lighting that matches the room. Keep its size and position. Do not change anything else: same real photo, camera angle, framing, lighting and colors, the projector screen, speakers, plant, windows, desks, monitors and chairs. Photorealistic, same photo quality as the original, do not redraw or stylize, no text, no logos, no watermark.
```
