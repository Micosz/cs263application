import Link from "next/link";
import { TopBar } from "@/components/bits";
import { Icon } from "@/components/Icon";
import { requireAdmin } from "@/lib/auth";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { listRoundsForAdmin, ROUND_STATUS_LABELS, type AdminRoundRow, type RoundStatus } from "@/services/rounds";

export const metadata = { title: "รอบทบทวน" };

const GROUPS: { status: RoundStatus; title: string; empty?: string }[] = [
  { status: "current", title: "เปิดอยู่", empty: "ตอนนี้ไม่มีรอบที่เปิดอยู่" },
  { status: "upcoming", title: "ยังไม่เริ่ม" },
  { status: "past", title: "ปิดแล้ว" },
];

/** รอบทบทวนทั้งหมด แยกเป็นเปิดอยู่ / ยังไม่เริ่ม / ปิดแล้ว */
export default async function AdminRoundsPage() {
  const admin = await requireAdmin();
  const { rounds, total } = await listRoundsForAdmin(admin);

  return (
    <>
      <TopBar
        title="รอบทบทวน"
        back="/admin"
        right={
          <Link href="/admin/rounds/new" className="btn-outline-red">
            เพิ่มรอบ
          </Link>
        }
      />
      <div className="content narrow">
        {GROUPS.map((g) => {
          // ยังไม่เริ่ม: ใกล้สุดก่อน, อื่น ๆ: ใหม่สุดก่อน
          const items = rounds.filter((r) => r.status === g.status);
          if (g.status === "upcoming") items.reverse();
          if (!items.length && !g.empty) return null;
          return (
            <section key={g.status}>
              <h2 className="section-title strong">{g.title}</h2>
              {items.length ? (
                <div className="list">
                  {items.map((r) => (
                    <RoundRow key={r.id} r={r} total={total} />
                  ))}
                </div>
              ) : (
                <div className="list">
                  <p className="empty">
                    {g.empty}
                    {rounds.length ? null : " เริ่มจากกด “เพิ่มรอบ”"}
                  </p>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

function RoundRow({ r, total }: { r: AdminRoundRow; total: number }) {
  const pct = total ? Math.round((r.reviewed / total) * 100) : 0;
  return (
    <Link href={`/admin/rounds/${r.id}`} className="item">
      <span className="k-icon admin-icon">
        <Icon name="clock" />
      </span>
      <span className="item-body">
        <span className="item-title">
          {r.name}
          <span className={`tag${r.status === "current" ? " admin" : r.status === "past" ? " off" : ""}`}>
            {ROUND_STATUS_LABELS[r.status]}
          </span>
        </span>
        <span className="meta">
          {fmtDateTime(r.startsAt)} ถึง {fmtDateTime(r.endsAt)}
        </span>
        {r.status !== "upcoming" ? (
          <span className="meta">
            ทบทวนแล้ว {fmtNumber(r.reviewed)} จาก {fmtNumber(total)} รายการ ({pct}%)
          </span>
        ) : null}
      </span>
      <Icon name="chevronRight" size={18} color="var(--muted)" />
    </Link>
  );
}
