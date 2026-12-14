import Link from "next/link";
import { fmtDate, fmtTime } from "@/lib/format";
import { adminActionLabel, type AdminLogRow } from "@/services/audit";

/** ลิงก์ไปหน้าของสิ่งที่ถูกแก้ หน้าแอดมินส่วนอื่นเพิ่มชนิดใหม่ได้ เช่น room: (id) => `/admin/rooms/${id}` */
const TARGET_HREF: Record<string, (id: string) => string> = {
  user: (id) => `/admin/users/${id}`,
  review_round: (id) => `/admin/rounds/${id}`,
};

const FIELD_LABELS: Record<string, string> = {
  username: "ชื่อผู้ใช้ TU",
  fullName: "ชื่อ-นามสกุล",
  position: "ตำแหน่ง",
  departmentId: "สาขา",
  role: "บทบาท",
  name: "ชื่อ",
  startsAt: "เริ่ม",
  endsAt: "ปิดรอบ",
};
const ROLE_TEXT: Record<string, string> = { staff: "บุคลากร", admin: "ผู้ดูแลระบบ" };

/** สรุปรายละเอียดที่อ่านได้จาก details (รูปแบบที่ src/services/admin.ts บันทึก) */
function describeDetails(row: AdminLogRow): string | null {
  const d = (row.details ?? {}) as Record<string, unknown>;
  const parts: string[] = [];
  if (d.changes && typeof d.changes === "object") {
    for (const [k, v] of Object.entries(d.changes as Record<string, { from: unknown; to: unknown }>)) {
      const label = FIELD_LABELS[k] ?? k;
      parts.push(k === "departmentId" || !v ? `เปลี่ยน${label}` : `${label}: ${String(v.from || "-")} → ${String(v.to || "-")}`);
    }
  }
  if (row.action === "user.role" && typeof d.from === "string" && typeof d.to === "string") {
    parts.push(`${ROLE_TEXT[d.from] ?? d.from} → ${ROLE_TEXT[d.to] ?? d.to}`);
  }
  if (typeof d.lineDisplayName === "string") parts.push(`LINE เดิม: ${d.lineDisplayName}`);
  if (typeof d.sessionsEnded === "number" && d.sessionsEnded > 0) {
    parts.push(`ออกจากระบบ ${d.sessionsEnded} อุปกรณ์`);
  }
  if (typeof d.expiresAt === "string") parts.push(`ใช้ได้ถึง ${fmtDate(new Date(d.expiresAt))}`);
  // รอบทบทวน: ช่วงเวลาตอนเพิ่ม/ลบ (เก็บเป็นข้อความเวลาไทยแล้ว) และสรุปผลการส่งแจ้งเตือน
  if (!d.changes && typeof d.startsAt === "string" && typeof d.endsAt === "string") {
    parts.push(`${d.startsAt} ถึง ${d.endsAt}`);
  }
  if (typeof d.recipients === "number") {
    const n = (k: string) => (typeof d[k] === "number" ? (d[k] as number) : 0);
    parts.push(
      `ผู้รับ ${n("recipients")} คน: ส่งสำเร็จ ${n("sent")}, ไม่สำเร็จ ${n("failed")}, ข้าม ${n("skipped")}` +
        (n("alreadySent") ? `, ได้รับก่อนหน้าแล้ว ${n("alreadySent")}` : ""),
    );
  }
  if (d.via === "script") parts.push("ผ่านสคริปต์");
  if (d.via === "cron") parts.push("งานอัตโนมัติรายวัน");
  return parts.length ? parts.join(", ") : null;
}

const isCron = (r: AdminLogRow) => (r.details as { via?: unknown } | null)?.via === "cron";

/** บันทึกการทำงานของผู้ดูแลระบบ: ใคร ทำอะไร กับอะไร เมื่อไร (จัดกลุ่มตามวัน) */
export function AuditList({
  rows,
  showTarget = true,
  empty = "ยังไม่มีบันทึก",
}: {
  rows: AdminLogRow[];
  showTarget?: boolean;
  empty?: string;
}) {
  if (!rows.length) return <p className="empty">{empty}</p>;
  const days: { day: string; items: AdminLogRow[] }[] = [];
  for (const r of rows) {
    const day = fmtDate(r.createdAt);
    if (days.at(-1)?.day !== day) days.push({ day, items: [] });
    days.at(-1)!.items.push(r);
  }
  return (
    <>
      {days.map((d) => (
        <section key={d.day}>
          <h3 className="day-head">{d.day}</h3>
          <div className="list">
            {d.items.map((r) => {
              const href = r.targetId ? TARGET_HREF[r.targetType]?.(r.targetId) : undefined;
              const sub = describeDetails(r);
              return (
                <div key={r.id} className="history-row">
                  <time dateTime={r.createdAt.toISOString()}>{fmtTime(r.createdAt)}</time>
                  <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                    <b>{r.actor?.fullName ?? (isCron(r) ? "ระบบอัตโนมัติ" : "สคริปต์บนเซิร์ฟเวอร์")}</b> {adminActionLabel(r.action)}
                    {showTarget && r.targetLabel ? (
                      <>
                        {" "}
                        {href ? <Link href={href}>{r.targetLabel}</Link> : r.targetLabel}
                      </>
                    ) : null}
                    {sub ? <span className="sub">{sub}</span> : null}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
