# ภาพที่ต้องเจนสำหรับสไลด์ปลายภาค

ทุกภาพคือภาพเดิมจากสไลด์กลางภาค วาดใหม่ให้เข้ากับธีมลายเส้น แต่คงมุมกล้องและตำแหน่งของเดิมไว้ ให้อาจารย์จำได้
เปิด `image-pack/index.html` ดูภาพเดิมคู่กับ prompt และปุ่มคัดลอก ภาพเดิมอยู่ในโฟลเดอร์ `image-pack/` ชื่อ `*_ref.jpg`

วิธีใช้: แนบภาพเดิมเป็นภาพอ้างอิง (image to image) แล้ววาง prompt ของข้อนั้น ถ้าอยากได้แบบภาพถ่ายเหมือนเดิม ให้ลบประโยคตั้งแต่ Redraw it as ออก
G1 G2 G3 เป็นจุดที่กล้องซูมเข้า เปลี่ยนภาพแล้วต้องวัดตำแหน่งจอใหม่ แก้ `cam0` และ `dive` ของสไลด์ `intro`, `cover`, `scene`

| รหัส | ภาพ | ใช้ที่ | สัดส่วน | ต้องมี |
|---|---|---|---|---|
| G1 | ฉากเปิด หน้าสำนักงานภาค | ฉากเปิด (แทน asset sd-office) | 16:9 ขนาด 1672x941 | ต้องมีจอคอมบนโต๊ะฝั่งขวาตำแหน่งเดิม ให้อาจารย์คิดว่าจะซูมไปจอนั้นเหมือนครั้งก่อน แต่จริงๆ กล้องซูมเข้าตู้จอ kiosk ทางซ้าย ซึ่งก็ต้องอยู่ตำแหน่งเดิมด้วย และป้ายสีแดงเหนือกระจกเหมือนเดิม |
| G2 | หน้าปก โต๊ะคอม | หน้าปกและหน้าขอบคุณ (แทน asset cover) | 16:9 ขนาด 1672x941 | ต้องมีสองจอเหมือนเดิม จอใหญ่ขวาบนกับโน้ตบุ๊กซ้ายล่าง จอว่างสีเข้มทั้งคู่ กล้องซูมเข้าจอล่าง (โน้ตบุ๊ก) |
| G3 | ห้องแล็บตอนตรวจนับ | หน้า 1 ปัญหาตอนตรวจนับ (แทน asset lab) | 16:9 ขนาด 1672x941 | ต้องมีรูปกรอบเล็กบนผนังซ้ายข้างต้นไม้ตำแหน่งเดิม กล้องซูมเข้ารูปนี้ |
| G4 | ทางเดินหน้าห้อง | หน้า 1 กล่อง 2–3 สัปดาห์ หรือหน้า 2 (ภาพใหม่) | กว้าง 3:1 ขนาด 2172x724 | ประตูไม้เหมือนกันเรียงยาว เป็นภาพที่อาจารย์เห็นตอนเล่าว่าต้องเดินหาทีละห้อง |
| G5 | จอคอมกับไฟล์ Excel | หน้า 1 ข้างตาราง Excel (ภาพใหม่) | 16:9 ขนาด 1672x941 | จอกลางภาพว่างไว้ ผมจะวางตาราง Excel ลงในจอเอง |
| G6 | คน 3 คนกับโต๊ะทำงาน | หน้า 2 ผู้ได้รับผลกระทบ (แทนไอคอนคน 3 อัน) | 3:2 ขนาด 1536x1024 | คน 3 คนแยกกันชัด ซ้ายนั่งกับโน้ตบุ๊ก กลางนั่งกับคอม ขวายืนถือแท็บเล็ต |
| G7 | มือถือ โน้ตบุ๊ก และแจ้งเตือน | หน้า 4 ทางออก ตรงกลาง (ภาพใหม่) | 1:1 ขนาด 1254x1254 | มีมือถือที่มีการแจ้งเตือน ลูกศรส่งต่อไปโน้ตบุ๊ก เหมือนภาพเดิม |
| G8 | จอหลายเครื่องกับเครื่องหมายถูก | หน้า 11 การวัดผล หรือหน้าขอบคุณ (ภาพใหม่) | 1:1 ขนาด 1254x1254 | จอ โน้ตบุ๊ก มือถือ แท็บเล็ต มีเครื่องหมายถูก และแม่กุญแจ เหมือนภาพเดิม |

## G1 ฉากเปิด หน้าสำนักงานภาค

ภาพอ้างอิง `image-pack/G1_office_ref.jpg`

```
Use the attached reference image. Keep the same camera angle, framing, layout and object positions so it is instantly recognizable as the same picture. Keep the white kiosk stand with a dark rectangular screen at the far left in exactly the same place, the long glass wall, the red sign band above the glass (leave the band empty), the reception counter and shelves on the right with the computer monitors on the right-hand desk kept exactly where they are and clearly visible, the two armchairs in front. Redraw it as a clean hand-drawn doodle illustration: black ink outlines of even weight, plain white background, flat fills, light grey for shadows, one accent color yellow #FFD13F used sparingly, no gradients, no photo texture, no text, no letters, no logos, no watermark.
```

## G2 หน้าปก โต๊ะคอม

ภาพอ้างอิง `image-pack/G2_cover_desk_ref.jpg`

```
Use the attached reference image. Keep the same camera angle, framing, layout and object positions so it is instantly recognizable as the same picture. Keep the large desktop monitor at the upper right with a dark blank screen facing the viewer, the open laptop at the lower left with a dark blank screen facing the viewer, the green office chair, the small projector in front, the phone on the right and the potted plant, all in the same positions. Redraw it as a clean hand-drawn doodle illustration: black ink outlines of even weight, plain white background, flat fills, light grey for shadows, one accent color yellow #FFD13F used sparingly, no gradients, no photo texture, no text, no letters, no logos, no watermark.
```

## G3 ห้องแล็บตอนตรวจนับ

ภาพอ้างอิง `image-pack/G3_lab_ref.jpg`

```
Use the attached reference image. Keep the same camera angle, framing, layout and object positions so it is instantly recognizable as the same picture. Keep the blank white projector screen at the top centre with the two speakers, the small framed picture on the left wall next to the potted plant in exactly the same place, the window on the far left, and the rows of desks with monitors and office chairs. Redraw it as a clean hand-drawn doodle illustration: black ink outlines of even weight, plain white background, flat fills, light grey for shadows, one accent color yellow #FFD13F used sparingly, no gradients, no photo texture, no text, no letters, no logos, no watermark.
```

## G4 ทางเดินหน้าห้อง

ภาพอ้างอิง `image-pack/G4_corridor_ref.jpg`

```
Use the attached reference image. Keep the same camera angle, framing, layout and object positions so it is instantly recognizable as the same picture. Keep the long row of identical wooden doors with frosted glass windows between them, the empty shiny floor and the ceiling lights. Add a few small question marks floating above the doors. Redraw it as a clean hand-drawn doodle illustration: black ink outlines of even weight, plain white background, flat fills, light grey for shadows, one accent color yellow #FFD13F used sparingly, no gradients, no photo texture, no text, no letters, no logos, no watermark.
```

## G5 จอคอมกับไฟล์ Excel

ภาพอ้างอิง `image-pack/G5_desk_monitor_ref.jpg`

```
Use the attached reference image. Keep the same camera angle, framing, layout and object positions so it is instantly recognizable as the same picture. Keep the monitor in the centre with a blank white screen, the keyboard and mouse on the wooden desk, the plant and window on the left and the bookshelf behind. Redraw it as a clean hand-drawn doodle illustration: black ink outlines of even weight, plain white background, flat fills, light grey for shadows, one accent color yellow #FFD13F used sparingly, no gradients, no photo texture, no text, no letters, no logos, no watermark.
```

## G6 คน 3 คนกับโต๊ะทำงาน

ภาพอ้างอิง `image-pack/G6_people_ref.jpg`

```
Use the attached reference image. Keep the same camera angle, framing, layout and object positions so it is instantly recognizable as the same picture. Keep the three people in the same poses: one sitting with a laptop on the left, one at a desktop computer in the middle, one standing on the right holding a tablet, on the same raised platform. Redraw it as a clean hand-drawn doodle illustration: black ink outlines of even weight, plain white background, flat fills, light grey for shadows, one accent color yellow #FFD13F used sparingly, no gradients, no photo texture, no text, no letters, no logos, no watermark.
```

## G7 มือถือ โน้ตบุ๊ก และแจ้งเตือน

ภาพอ้างอิง `image-pack/G7_system_ref.jpg`

```
Use the attached reference image. Keep the same camera angle, framing, layout and object positions so it is instantly recognizable as the same picture. Keep the phone on the left showing a chat notification, the curved arrow pointing to the laptop, the laptop and monitor in the middle and the small labelled boxes in front, on the same round platform. Leave every screen simple and without text. Redraw it as a clean hand-drawn doodle illustration: black ink outlines of even weight, plain white background, flat fills, light grey for shadows, one accent color yellow #FFD13F used sparingly, no gradients, no photo texture, no text, no letters, no logos, no watermark.
```

## G8 จอหลายเครื่องกับเครื่องหมายถูก

ภาพอ้างอิง `image-pack/G8_devices_ref.jpg`

```
Use the attached reference image. Keep the same camera angle, framing, layout and object positions so it is instantly recognizable as the same picture. Keep the monitor, laptop, tablet and phone with check marks on their screens and the padlock on the right, on the same round platform. Redraw it as a clean hand-drawn doodle illustration: black ink outlines of even weight, plain white background, flat fills, light grey for shadows, one accent color yellow #FFD13F used sparingly, no gradients, no photo texture, no text, no letters, no logos, no watermark.
```
