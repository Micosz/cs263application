/**
 * รูปประเภทครุภัณฑ์ใน public/types/ (มีทั้ง .svg สำหรับเว็บ และ .png สำหรับข้อความ LINE)
 * ประเภทที่ผู้ดูแลระบบเพิ่มใหม่จะยังไม่มีรูปของตัวเอง จึงใช้รูปกล่องทั่วไป (generic) แทน
 * ไม่ให้เว็บหรือข้อความ LINE แสดงรูปเสีย
 * เพิ่มรูปให้ประเภทใหม่: วาง <key>.svg ใน public/types แล้วรัน npm run icons:png และเพิ่ม key ในรายการนี้
 */
export const TYPE_IMAGE_KEYS: ReadonlySet<string> = new Set([
  "laptop",
  "monitor",
  "chair",
  "desktop",
  "projector",
  "printer",
  "ups",
]);

export const GENERIC_TYPE_IMAGE = "generic";

export const hasTypeImage = (type: string) => TYPE_IMAGE_KEYS.has(type);

/** path ของรูปประเภท เช่น /types/laptop.svg (ไม่มีรูป → /types/generic.svg) */
export const typeImagePath = (type: string, ext: "svg" | "png" = "svg") =>
  `/types/${hasTypeImage(type) ? type : GENERIC_TYPE_IMAGE}.${ext}`;
