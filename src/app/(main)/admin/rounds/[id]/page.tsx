import Link from "next/link";
import { Avatar, StateCard, TopBar } from "@/components/bits";
import { AuditList } from "@/components/AuditList";
import { Icon } from "@/components/Icon";
import type { NotificationStatus, RoundNotificationKind } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { REVIEW_LABEL } from "@/lib/history";
import { isMessagingConfigured } from "@/lib/line/config";
import { listAdminLog } from "@/services/audit";
import { ROUND_KIND_LABELS, ROUND_REMINDER_DAYS } from "@/services/round-notify";
import {
  getRoundForAdmin,
  getRoundProgress,
  listRoundNotifications,
  ROUND_STATUS_LABELS,
  type RoundNotificationRow,
} from "@/services/rounds";
import { RoundNotifyActions } from "./RoundActions";

export const metadata = { title: "รอบทบทวน" };

const STATUS_TEXT: Record<NotificationStatus, [string, string]> = {
  sent: ["ส่งแล้ว", "tone-ok"],
  failed: ["ส่งไม่สำเร็จ", "tone-err"],
  skipped: ["ข้าม", "tone-warn"],
  pending: ["รอส่ง", "tone-info"],
};
const KINDS: RoundNotificationKind[] = ["review_round_opened", "review_round_reminder"];

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

/** ความคืบหน้าของรอบ (ทั้งหมด / ตามผู้รับผิดชอบ / ตามห้อง) และการแจ้งเตือนทาง LINE */
export default async function AdminRoundPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const admin = await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  let round: Awaited<ReturnType<typeof getRoundForAdmin>>;
  try {
    round = await getRoundForAdmin(admin, id);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    return (
      <>
        <TopBar title="รอบทบทวน" back="/admin/rounds" />
        <StateCard title="ไม่พบรอบทบทวน" message={e.message} action={{ href: "/admin/rounds", label: "กลับไปรายการรอบ" }} />
      </>
    );
  }
  const [progress, notes, log] = await Promise.all([
    getRoundProgress(admin, round.id),
    listRoundNotifications(admin, round.id),
    listAdminLog(admin, { target: { type: "review_round", id: round.id }, limit: 50 }),
  ]);
  const { overall, byCustodian, byRoom } = progress;
  const remaining = overall.total - overall.reviewed;
  const activeCustodians = byCustodian.filter((c) => c.active);
  const candidates = {
    opened: activeCustodians.length,
    reminder: activeCustodians.filter((c) => c.total > c.reviewed).length,
  };
  const cronEnabled = !!process.env.CRON_SECRET?.trim();

  return (
    <>
      <TopBar
        title={round.name}
        back="/admin/rounds"
        right={
          <Link href={`/admin/rounds/${round.id}/edit`} className="btn-outline-red">
            แก้ไข
          </Link>
        }
      />
      <div className="content">
        {sp.created ? (
          <div className="alert ok" role="status">
            <Icon name="check" size={19} color="#2F7A3A" />
            <span>
              <strong>เพิ่มรอบทบทวนแล้ว</strong>
              {round.status === "current"
                ? "รอบนี้เริ่มแล้ว กดส่งแจ้งเตือนเปิดรอบด้านล่างเพื่อแจ้งผู้รับผิดชอบทาง LINE"
                : "เมื่อถึงเวลาเริ่ม ส่งแจ้งเตือนเปิดรอบได้จากหน้านี้"}
            </span>
          </div>
        ) : null}

        <div className="desk-2 pad" style={{ paddingTop: 12 }}>
          <div className="stack" style={{ gap: 12 }}>
            <div className="card pad16" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <span style={{ fontSize: 18, fontWeight: 700, overflowWrap: "anywhere" }}>{round.name}</span>
                <span className={`tag${round.status === "current" ? " admin" : round.status === "past" ? " off" : ""}`}>
                  {ROUND_STATUS_LABELS[round.status]}
                </span>
              </span>
              <span className="meta">เริ่ม {fmtDateTime(round.startsAt)}</span>
              <span className="meta">ปิดรอบ {fmtDateTime(round.endsAt)}</span>
            </div>

            <section className="card pad16" aria-labelledby="progress-title">
              <h2 id="progress-title" style={{ fontSize: 15, fontWeight: 600, color: "var(--muted)" }}>
                ความคืบหน้า
              </h2>
              <p style={{ marginTop: 4, fontSize: 22, fontWeight: 700 }}>
                ทบทวนแล้ว {fmtNumber(overall.reviewed)} จาก {fmtNumber(overall.total)} รายการ
              </p>
              <div
                className="progress"
                role="progressbar"
                aria-label="ทบทวนแล้ว"
                aria-valuemin={0}
                aria-valuemax={overall.total}
                aria-valuenow={overall.reviewed}
              >
                <div style={{ width: `${pct(overall.reviewed, overall.total)}%` }} />
              </div>
              <p className="meta" style={{ marginTop: 8 }}>
                {remaining ? `เหลือ ${fmtNumber(remaining)} รายการ (${pct(overall.reviewed, overall.total)}%)` : "ทบทวนครบทุกรายการแล้ว"}
              </p>
              {overall.reviewed ? (
                <p className="meta" style={{ marginTop: 2 }}>
                  <span className="tone-ok">{REVIEW_LABEL.ok} {fmtNumber(overall.ok)}</span>,{" "}
                  <span className="tone-warn">{REVIEW_LABEL.broken} {fmtNumber(overall.broken)}</span>,{" "}
                  <span className="tone-err">{REVIEW_LABEL.missing} {fmtNumber(overall.missing)}</span>
                </p>
              ) : null}
              <p className="note" style={{ marginTop: 10, fontSize: 13.5 }}>
                <Icon name="info" size={16} />
                <span>นับจากครุภัณฑ์ที่ต้องทบทวนตอนนี้ ตามผู้รับผิดชอบและห้องปัจจุบันของแต่ละชิ้น</span>
              </p>
            </section>
          </div>

          <section className="card round-notify" aria-labelledby="notify-title">
            <div className="kv" style={{ minHeight: 60, borderBottom: 0 }}>
              <span className="k-icon" style={{ width: "auto" }}><Icon name="chat" /></span>
              <span style={{ flex: 1, display: "flex", flexDirection: "column", lineHeight: 1.4, minWidth: 0 }}>
                <h2 id="notify-title" style={{ fontSize: 16, fontWeight: 400 }}>แจ้งเตือนทาง LINE</h2>
                {KINDS.map((k) => (
                  <span key={k} style={{ fontSize: 13.5 }} className="muted">
                    {ROUND_KIND_LABELS[k]}: {summaryText(notes.summary[k])}
                  </span>
                ))}
              </span>
            </div>
            {round.status === "current" ? (
              <RoundNotifyActions roundId={round.id} candidates={candidates} messagingConfigured={isMessagingConfigured()} />
            ) : (
              <p className="note" style={{ padding: "0 16px 16px", fontSize: 14 }}>
                <Icon name="info" size={18} />
                <span>
                  {round.status === "upcoming"
                    ? "ส่งแจ้งเตือนได้เมื่อรอบเริ่มแล้ว"
                    : "รอบนี้ปิดแล้ว ส่งแจ้งเตือนไม่ได้"}
                </span>
              </p>
            )}
            {round.status !== "past" ? (
              <p className="note" style={{ padding: "0 16px 16px", fontSize: 14 }}>
                <Icon name="clock" size={18} />
                <span>
                  {cronEnabled
                    ? `งานอัตโนมัติรายวัน (ประมาณ 08:00 น.) ส่งแจ้งเปิดรอบให้คนที่ยังไม่ได้รับ และเตือนคนที่ยังไม่ครบเมื่อเหลือไม่เกิน ${ROUND_REMINDER_DAYS} วันก่อนปิดรอบ`
                    : "ยังไม่ได้ตั้งค่า CRON_SECRET งานแจ้งเตือนอัตโนมัติจึงปิดอยู่ ต้องกดส่งจากหน้านี้"}
                </span>
              </p>
            ) : null}
          </section>
        </div>

        <div className="desk-2 pad">
          <section>
            <h2 className="section-title strong" style={{ paddingLeft: 4 }}>ตามผู้รับผิดชอบ</h2>
            <div className="list" style={{ margin: 0 }}>
              {byCustodian.map((c) => (
                <div key={c.id} className="item">
                  <Avatar person={c} size={40} />
                  <span className="item-body">
                    <span className="item-title">
                      {c.fullName}
                      {!c.active ? <span className="tag off">ปิดการใช้งาน</span> : null}
                    </span>
                    <span className="meta">
                      ทบทวนแล้ว {fmtNumber(c.reviewed)} จาก {fmtNumber(c.total)}
                      {!c.hasLine ? ", ยังไม่เชื่อม LINE" : !c.notifyReview ? ", ปิดการแจ้งเตือน" : ""}
                    </span>
                    <span className="progress" style={{ marginTop: 6, display: "block" }} aria-hidden="true">
                      <span style={{ display: "block", height: 6, width: `${pct(c.reviewed, c.total)}%`, background: "var(--green)" }} />
                    </span>
                  </span>
                  <RemainingStatus total={c.total} reviewed={c.reviewed} />
                </div>
              ))}
              {!byCustodian.length ? <p className="empty">ยังไม่มีครุภัณฑ์ที่ต้องทบทวน</p> : null}
            </div>
          </section>
          <section>
            <h2 className="section-title strong" style={{ paddingLeft: 4 }}>ตามห้อง</h2>
            <div className="list" style={{ margin: 0 }}>
              {byRoom.map((r) => (
                <div key={r.id} className="item">
                  <span className="room-badge">{r.code}</span>
                  <span className="item-body">
                    <span className="item-title">{r.name || `ห้อง ${r.code}`}</span>
                    <span className="meta">
                      ทบทวนแล้ว {fmtNumber(r.reviewed)} จาก {fmtNumber(r.total)}
                    </span>
                    <span className="progress" style={{ marginTop: 6, display: "block" }} aria-hidden="true">
                      <span style={{ display: "block", height: 6, width: `${pct(r.reviewed, r.total)}%`, background: "var(--green)" }} />
                    </span>
                  </span>
                  <RemainingStatus total={r.total} reviewed={r.reviewed} />
                </div>
              ))}
              {!byRoom.length ? <p className="empty">ยังไม่มีครุภัณฑ์ที่ต้องทบทวน</p> : null}
            </div>
          </section>
        </div>

        <h2 className="section-title strong">ผลการส่งแจ้งเตือน</h2>
        {notes.rows.length ? (
          KINDS.map((k) => {
            const rows = notes.rows.filter((n) => n.kind === k);
            if (!rows.length) return null;
            return (
              <section key={k}>
                <h3 className="day-head">
                  {ROUND_KIND_LABELS[k]} ({rows.length} คน)
                </h3>
                <div className="list">
                  {rows.map((n) => (
                    <NotificationRow key={n.id} n={n} />
                  ))}
                </div>
              </section>
            );
          })
        ) : (
          <p className="empty">ยังไม่ได้ส่งแจ้งเตือนของรอบนี้</p>
        )}

        <h2 className="section-title strong">บันทึกของรอบนี้</h2>
        <AuditList rows={log} showTarget={false} empty="ยังไม่มีการเปลี่ยนแปลงจากหน้าผู้ดูแลระบบ" />
      </div>
    </>
  );
}

function summaryText(s: Record<NotificationStatus, number>) {
  const total = s.sent + s.failed + s.skipped + s.pending;
  if (!total) return "ยังไม่ได้ส่ง";
  const parts = [`ส่งแล้ว ${s.sent}`];
  if (s.failed) parts.push(`ส่งไม่สำเร็จ ${s.failed}`);
  if (s.skipped) parts.push(`ข้าม ${s.skipped}`);
  if (s.pending) parts.push(`รอส่ง ${s.pending}`);
  return `${parts.join(", ")} จาก ${total} คน`;
}

function RemainingStatus({ total, reviewed }: { total: number; reviewed: number }) {
  const left = total - reviewed;
  return left ? (
    <span className="status tone-warn">เหลือ {fmtNumber(left)}</span>
  ) : (
    <span className="status tone-ok">
      <Icon name="check" size={16} stroke={2.4} /> ครบ
    </span>
  );
}

function NotificationRow({ n }: { n: RoundNotificationRow }) {
  const [label, tone] = STATUS_TEXT[n.status];
  const when = n.sentAt ?? n.createdAt;
  return (
    <div className="item">
      <Avatar person={n.recipient} size={40} />
      <span className="item-body">
        <span className="item-title">{n.recipient.fullName}</span>
        <span className="meta" style={{ overflowWrap: "anywhere" }}>
          <b className={tone}>{label}</b>
          {n.error ? ` ${n.error}` : ""}
          {n.httpStatus ? ` (HTTP ${n.httpStatus})` : ""}
        </span>
        <span className="meta">
          {n.status === "sent" ? "ส่งเมื่อ" : "บันทึกเมื่อ"} {fmtDateTime(when)}
          {n.attempts > 1 ? `, ส่ง ${n.attempts} ครั้ง` : ""}
        </span>
      </span>
    </div>
  );
}
