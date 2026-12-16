# ภาพที่ต้องเจนเพิ่มสำหรับสไลด์ปลายภาค

สไลด์ใช้ได้แล้วโดยไม่ต้องมีภาพพวกนี้ ทุกภาพเป็นตัวอัปเกรดแทนภาพหรือไอคอนที่ใช้อยู่ ภาพอ้างอิงอยู่ในโฟลเดอร์ `image-refs/`

ธีมของเด็คคือ Stardew Valley ภาพที่เจนควรเป็น pixel art โทนอบอุ่นแบบเดียวกัน แต่ห้ามมีตัวละครหรือโลโก้ของเกม ใช้ภาพในเกมเป็นแค่ตัวอย่างลายเส้น

วิธีใส่ภาพเข้าเด็ค: แปลงเป็น WebP แล้วแทนค่าในก้อน `deck-assets` ของ `public/slides/index.html` ตามชื่อ asset ในตาราง ขนาดภาพควรมีสัดส่วนเท่ากับช่องที่ระบุ

| รหัส | ใช้ที่ | แทน asset | สัดส่วน | ภาพอ้างอิง |
|---|---|---|---|---|
| G1 | หน้าปก ภาพโต๊ะคอม | `cover` | 16:9 | `g1_cover_current.jpg`, `style_panorama.png` |
| G2 | หน้า 1 กล่อง 2–3 สัปดาห์ | ใหม่ วางในกล่องซ้ายล่าง | 1:1 | `g2_corridor.jpg`, `style_portraits.png` |
| G3 | หน้า 2 รูปคน 3 บทบาท | `sd-lewis`, `sd-penny`, `sd-robin` | 1:1 สามภาพ | `style_portraits.png` |
| G4 | หน้า 10 หัวคอลัมน์ | `sd-parsnip`, `sd-seeds`, `sd-trash` | 1:1 สามภาพ | `style_icons.png` |
| G5 | หน้าขอบคุณ ฉากหลังตอนถามตอบ | `sd-pano` บนหน้าขอบคุณ | 16:9 | `g5_lab.jpg`, `style_panorama.png` |

## G1 ภาพโต๊ะคอมบนหน้าปก

ข้อควรระวัง: ภาพนี้คือจุดซูมหลอกของหน้าปก ต้องมีจอใหญ่ด้านบนและโน้ตบุ๊กด้านล่างซ้ายเหมือนภาพเดิม ถ้าเปลี่ยนภาพต้องวัดมุมจอใหม่ แล้วแก้ `dive.feint` (จอใหญ่) กับ `dive.quad` (จอโน้ตบุ๊ก) ของสไลด์ `cover`

```
Cozy pixel art illustration in the style of a 16-bit farming life-sim game, a small office desk set:
a large desktop monitor on a stand at the upper right with a dark blank screen facing the viewer,
an open laptop at the lower left with a dark blank screen facing the viewer, a green office chair,
a small projector in front, a potted plant, warm cream background, soft lighting, clean edges,
both screens clearly rectangular and fully visible, no text, no logos, no characters, 16:9
```

## G2 กรรมการเดินหาของตามห้อง

```
Cozy pixel art scene in the style of a 16-bit farming life-sim game, a tired inspector holding a
clipboard walks down a long university corridor with many identical wooden doors, small question
marks float above the doors, a laptop and a projector are missing from a room, warm palette,
original character design, no text, no logos, square 1:1
```

## G3 รูปคน 3 บทบาท (แทนชาวเมืองจากเกม)

เจนทีละภาพ ใช้ลายเส้นเดียวกัน กรอบสี่เหลี่ยม ไม่มีพื้นหลังหรือพื้นหลังสีเดียว

```
Pixel art character portrait, 64x64 style upscaled, bust shot, in the style of 16-bit farming
life-sim dialogue portraits, original character, no text:
1) an older university inspector with glasses and a clipboard, kind but tired
2) a young lecturer holding a laptop, friendly, main character energy
3) a system administrator with a headset and a key ring, calm
```

## G4 ไอคอนหัวคอลัมน์ Release 1

```
Three pixel art item icons, 16x16 style upscaled, 16-bit farming game inventory icon style,
transparent background, no text:
1) a fully grown harvested crop in a small crate (done now)
2) a seed packet with a small calendar tag (next release)
3) a small wooden bin with crossed-out paper (not doing)
```

## G5 ฉากหลังหน้าขอบคุณตอนถามตอบ

```
Cozy pixel art panorama in the style of a 16-bit farming life-sim game, a university computer lab
at dusk seen through a large window, rows of desks with monitors, a projector screen glowing softly,
fireflies outside, calm and quiet mood, plenty of empty space in the upper left for a title,
no text, no logos, no characters from existing games, 16:9
```

ภาพในเกมที่ใช้ตกแต่งสไลด์ถอดมาจากไฟล์เกม Stardew Valley เป็นลิขสิทธิ์ของ ConcernedApe ใช้เพื่อการนำเสนอในวิชาเท่านั้น
