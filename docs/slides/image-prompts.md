# ภาพที่ต้องเจนสำหรับสไลด์ปลายภาค

สไลด์ใช้ภาพเดิมจากกลางภาคแบบไม่แก้ ให้อาจารย์จำได้ ภาพหน้าปก (โต๊ะคอมสองจอ) กับภาพห้องแล็บเป็นไฟล์เดิมทุกไบต์ ไม่ต้องเจน

**G1 เจนแล้วและใส่ในสไลด์แล้ว** (`image-pack/G1_generated.webp`) สไลด์ใช้แค่ส่วนจอทีวีจากภาพนี้ วางบนภาพถ่ายเดิม ส่วนอื่นเป็นภาพเดิมทุกพิกเซล จอที่ใช้ซูมอยู่ที่ `dive.quad` ของสไลด์ `intro`

เหตุผลที่เจน G1 ภาพหน้าสำนักงานภาค เพราะจอตู้ kiosk ในภาพเดิมเป็นจอเกือบสี่เหลี่ยมจัตุรัส ใส่สไลด์ 16:9 แล้วเล็กและมีแถบดำ ภาพใหม่ต้องเป็นภาพถ่ายเดิมทุกอย่าง เปลี่ยนแค่จอตู้ให้เป็นจอแนวนอน 16:9

ภาพคอมกับ Excel ในแผงโต๊ะฝั่งขวาต้องอยู่ที่เดิม เป็นจุดที่ตอนกลางภาคซูมเข้า รอบนี้ใช้หลอกให้อาจารย์คิดว่าจะซูมไปตรงนั้น แต่กล้องไปจอตู้ทางซ้ายแทน ภาพนี้สไลด์วางทับให้เองอยู่แล้ว ถ้าภาพที่เจนทำส่วนนี้เพี้ยนก็ไม่เป็นไร

## ไฟล์ในโฟลเดอร์ `image-pack/`

| ไฟล์ | คืออะไร | ใช้ยังไง |
|---|---|---|
| `G1_tv_mockup.png` | ภาพเดิมที่วางจอทีวีแนวนอน (จอดำ) ไว้ตำแหน่งและขนาดที่ต้องการแบบหยาบ | แนบเป็นภาพหลักตอนเจน |
| `G1_tv_mockup_with_slide.png` | แบบเดียวกัน แต่มีหน้าปกสไลด์อยู่ในจอ | ดูว่าตอนเปิดจะเป็นยังไง แนบเป็นภาพที่สองได้ |
| `slide_cover.png` | หน้าปกสไลด์ 1600x900 | สิ่งที่จะโผล่ในจอตอนซูม |
| `G1_office_ref.jpg` | ภาพถ่ายเดิมจากกลางภาค พร้อมภาพคอมกับ Excel ในแผงโต๊ะฝั่งขวาแบบที่เห็นตอนกลางภาค | ภาพเทียบว่าส่วนอื่นต้องเหมือนเดิม |

จอในภาพที่เจนควรเป็นจอดำ ไม่ต้องให้ AI วาดสไลด์ลงไป เพราะตอนนำเสนอสไลด์จริงจะถูกวางลงในจอเอง และ AI มักทำตัวหนังสือในจอเละ

## Prompt (แนบ `G1_tv_mockup.png` แล้วสั่งแบบแก้ภาพ)

```
Edit the attached photo. It is a real photo with a rough paste-in of a TV on the white kiosk stand at the far left. Make that TV look real: a landscape 16:9 digital signage display mounted on the kiosk stand, thin white bezel, glossy black screen facing the camera straight on, real shadows and reflections that match the photo's lighting. Keep its size and position. Do not change anything else: same real photo, same camera angle, framing, lighting and colors, the red sign with its Thai text, the glass wall, the reception counter, the small picture of a computer showing a spreadsheet inside the blue partition on the right-hand desk (keep it exactly as it is), the chairs and the trees outside. Photorealistic, same photo quality as the original, do not redraw or stylize, no added text, no logos, no watermark.
```

ถ้าภาพที่ได้มีจุดอื่นเพี้ยน เช่นตัวหนังสือไทยบนป้ายแดงเละ ให้ส่งมาได้เลย จะตัดเอาแค่ส่วนจอตู้ไปวางบนภาพถ่ายเดิม ภาพที่เหลือจะเป็นภาพเดิมทุกพิกเซล แล้ววัดมุมจอใหม่ใส่ใน `dive.quad` ของสไลด์ `intro`
