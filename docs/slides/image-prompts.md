# ภาพที่ต้องเจนสำหรับสไลด์ปลายภาค

สไลด์ใช้ภาพเดิมจากกลางภาคให้อาจารย์จำได้ เจนเฉพาะจุดที่ต้องมีจอให้สไลด์อยู่ข้างใน จอทุกจอต้อง "เปิดอยู่แล้ว" ตั้งแต่เห็นภาพครั้งแรก ไม่ใช่ภาพโผล่ขึ้นมาตอนกดถัดไป

| รหัส | ภาพ | จอที่ต้องมี | ในจอจะเป็นอะไร | สถานะ |
|---|---|---|---|---|
| G1 | หน้าสำนักงานภาค (ฉากเปิด) | ทีวีแนวนอนบนขาตู้ทางซ้าย | หน้าปก | เจนแล้ว ใส่ในสไลด์แล้ว |
| G2 | โต๊ะคอมสองจอ (หน้าปก) | จอใหญ่ขวาบน และโน้ตบุ๊กซ้ายล่าง | โน้ตบุ๊ก = หน้า 1 (จอที่ซูมเข้าจริง)  จอใหญ่ = หน้า 2 (ตัวหลอก) | ไม่ต้องเจน ใช้ภาพเดิม ตัดแขนเก้าอี้ (`sd-arm`) วางทับหน้าสไลด์ในจอใหญ่แทน เพราะ AI ย้ายเก้าอี้ไม่พ้นจอ 2 รอบ |
| G3 | ห้องแล็บ (หน้า 1) | ทีวีบนผนังซ้าย แทนรูปกรอบเดิม | จอดำ (ถ้าเปิดสไลด์ไว้จะเห็นชัดเกิน) หน้า 2 โผล่ตอนซูม จอโปรเจกเตอร์ใหญ่คือตัวหลอก | เจนแล้ว ใส่ในสไลด์แล้ว (`G3_generated.webp`) |

กติกาเดียวกันทุกภาพ
- จอในภาพที่เจนต้องเป็นจอดำ ไม่ต้องให้ AI วาดสไลด์ลงไป สไลด์จริงจะถูกวางลงในจอเอง และ AI มักทำตัวหนังสือในจอเละ
- ภาพ `*_mockup_with_*.png` มีไว้ดูว่าตอนนำเสนอจะออกมาแบบไหน แนบเป็นภาพที่สองตอนเจนได้
- เจนแล้วส่งไฟล์มา จะตัดเฉพาะส่วนที่เปลี่ยนไปวางบนภาพเดิม แล้ววัดมุมจอใหม่ใส่ใน `dive.quad` ของสไลด์นั้น

## G1 หน้าสำนักงานภาค (เสร็จแล้ว)

ใช้ภาพ `G1_generated.webp` แค่ส่วนจอทีวี วางบนภาพถ่ายเดิม ส่วนอื่นเป็นภาพเดิมทุกพิกเซล ภาพคอมกับ Excel ในแผงโต๊ะขวาวางทับไว้เป็นตัวหลอกตามแบบกลางภาค

ไฟล์: `G1_office_ref.jpg`, `G1_tv_mockup.png`, `G1_tv_mockup_with_slide.png`, `slide_cover.png`

## G2 โต๊ะคอมสองจอ (หน้าปก)

ปัญหาของภาพเดิม: พนักเก้าอี้บังมุมขวาล่างของจอใหญ่ วางหน้า 2 ลงไปแล้วจะโดนบัง

ไฟล์
- `G2_cover_ref.jpg` ภาพเดิม
- `G2_cover_mockup.png` ภาพเดิมที่ทาจอทั้งสองเป็นสีดำ จอใหญ่ทาเต็มทับเก้าอี้ให้เห็นขนาดจอที่ต้องการ **แนบไฟล์นี้ตอนเจน**
- `G2_cover_mockup_with_slides.png` แบบที่มีหน้า 1 ในโน้ตบุ๊ก และหน้า 2 ในจอใหญ่
- `slide_1.png`, `slide_2.png` หน้าสไลด์ที่จะอยู่ในจอ

Prompt (แนบ `G2_cover_mockup.png` แล้วสั่งแบบแก้ภาพ)

```
Edit the attached image. Keep the same 3D illustration style, soft cream background, camera angle, layout and every object in the same place and size: the large desktop monitor at the upper right, the open laptop at the lower left, the green office chair, the small projector, the phone with the green bell, the tag, the plants and the pencil cup. Two changes only: 1) move the green office chair slightly to the right so its armrest no longer covers any part of the large monitor, the whole monitor screen must be visible; 2) both the monitor and the laptop show a plain glossy black screen facing the viewer, exactly where the black rectangles are. Clean edges, no text, no logos, no watermark.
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
