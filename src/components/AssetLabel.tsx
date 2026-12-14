import "server-only";
import JsBarcode from "jsbarcode";
import { Sketch } from "./Sketch";

function Barcode({ code }: { code: string }) {
  // สร้าง Code 128 ใน server จากเลขจริง ถ้ารหัสมีอักษรที่เข้ารหัสไม่ได้ให้แสดงเฉพาะข้อความ
  if (!/^[ -~]+$/.test(code)) return null;
  const target: { encodings: { data: string }[] } = { encodings: [] };
  JsBarcode(target, code, { format: "CODE128", displayValue: false });
  const bits = target.encodings.map((part) => part.data).join("");
  const bars = Array.from(bits.matchAll(/1+/g), (match) => `M${match.index} 0h${match[0].length}v1H${match.index}Z`);
  return (
    <svg className="asset-bars" viewBox={`0 0 ${bits.length} 1`} width={bits.length} preserveAspectRatio="none" shapeRendering="crispEdges" aria-hidden="true">
      <path d={bars.join("")} />
    </svg>
  );
}

/**
 * ฉลากครุภัณฑ์: ภาพลายเส้น ชื่อ บาร์โค้ด และเลข
 * สร้างฝั่ง server เท่านั้น ส่วน client component รับเป็น ReactNode เพื่อไม่ต้องส่ง JsBarcode ไปเบราว์เซอร์
 * heading: ใช้เป็นหัวเรื่องของหน้า แสดงชื่อเต็มไม่ตัดบรรทัด
 */
export function AssetLabel({
  asset,
  heading,
  children,
}: {
  asset: { code: string; type: string; name: string };
  heading?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <span className="asset-label">
      <Sketch type={asset.type} className="asset-sketch" />
      <span className="item-body">
        <span className={heading ? "label-name" : "item-title"} role={heading ? "heading" : undefined} aria-level={heading ? 2 : undefined}>
          {asset.name}
        </span>
        <Barcode code={asset.code} />
        <span className="asset-serial">{asset.code}</span>
        {children}
      </span>
    </span>
  );
}
