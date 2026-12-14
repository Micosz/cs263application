"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Thread } from "@/components/bits";
import { Sheet, usePost, useRefresh } from "@/components/client";
import { Icon } from "@/components/Icon";

type P = { id: string; fullName: string };

export type RequestViewProps = {
  role: "recipient" | "sender" | "viewer";
  meId: string;
  /** ฉลากครุภัณฑ์ที่ render จาก server */
  label: ReactNode;
  req: {
    id: string;
    status: "pending" | "accepted" | "rejected" | "cancelled";
    reason: string;
    responseReason: string | null;
    createdAtText: string;
    respondedAtText: string | null;
    from: P;
    to: P & { hasLine: boolean };
    fromRoomCode: string;
    toRoomCode: string | null;
    currentRoomCode: string;
    asset: { id: string; name: string };
    notification: { status: string; error: string | null } | null;
  };
};

const REASONS = ["ห้องไม่มีที่วาง", "ไม่ได้ใช้เครื่องนี้", "ส่งผิดคน", "ยังไม่ได้รับเครื่อง"];
const first = (s: string) => s.split(" ")[0] ?? s;

export function RequestView({ role, meId, label, req }: RequestViewProps) {
  const refresh = useRefresh();
  const [sheet, setSheet] = useState<"accept" | "reject" | "cancel" | null>(null);
  const [reason, setReason] = useState(REASONS[0]);
  const [done, setDone] = useState<"accepted" | "rejected" | null>(null);
  const [lineSent, setLineSent] = useState(false);
  const [touched, setTouched] = useState(false);
  const act = usePost<{ alreadyDone: boolean; status: string; notification: string | null }>();
  const resend = usePost<{ status: string; error: string | null }>();
  const [resendResult, setResendResult] = useState<{ status: string; error: string | null } | null>(null);

  const from = first(req.from.fullName);
  const to = first(req.to.fullName);
  const newRoom = req.toRoomCode ?? req.fromRoomCode;

  async function accept() {
    const r = await act.run(`/api/transfers/${req.id}/accept`);
    if (r) {
      setSheet(null);
      setLineSent(r.notification === "sent");
      setDone("accepted");
      refresh();
    } else refresh();
  }
  async function reject() {
    setTouched(true);
    if (!reason.trim()) return;
    const r = await act.run(`/api/transfers/${req.id}/reject`, { reason });
    if (r) {
      setSheet(null);
      setLineSent(r.notification === "sent");
      setDone("rejected");
      refresh();
    } else refresh();
  }
  async function cancel() {
    const r = await act.run(`/api/transfers/${req.id}/cancel`);
    if (r) {
      setSheet(null);
      refresh();
    }
  }
  async function doResend() {
    const r = await resend.run(`/api/transfers/${req.id}/notify`);
    if (r) {
      setResendResult(r);
      refresh();
    }
  }

  const errorBox = act.error ? (
    <div className="alert err" role="alert">
      <Icon name="warning" size={19} color="var(--red)" />
      <span>
        <strong>{act.error.code === "already_answered" ? "คำขอถูกตอบแล้ว" : act.error.status === 403 ? "ไม่ใช่ผู้รับที่ระบุ" : "ทำรายการไม่สำเร็จ"}</strong>
        {act.error.error}
      </span>
    </div>
  ) : null;

  /* ---------- หลังตอบ ---------- */
  if (done) {
    const acc = done === "accepted";
    return (
      <>
        <div className="content narrow">
          <div className="done" role="status">
            <h2>
              <Icon name="check" size={26} stroke={2.8} color="var(--green)" />
              {acc ? "คุณรับเครื่องนี้แล้ว" : "ส่งคำตอบแล้ว"}
            </h2>
            <p>
              {acc
                ? `ครุภัณฑ์อยู่ในของคุณแล้ว${lineSent ? ` และระบบแจ้ง${from}ทาง LINE แล้ว` : ` ${from}จะเห็นผลในหน้าคำขอบนเว็บ`}`
                : `${from}จะเห็นเหตุผล “${reason.trim()}” ${lineSent ? "ทาง LINE" : "ในหน้าคำขอบนเว็บ"}`}
            </p>
            <div className="label-card">
              {label}
              <div className="label-foot">
                <span className="route">{acc ? `คุณดูแล อยู่ห้อง ${newRoom}` : `ยังอยู่กับ${from} ห้อง ${req.fromRoomCode}`}</span>
              </div>
            </div>
          </div>
        </div>
        <div className="actionbar">
          <Link href="/requests" className="btn secondary">กลับไปคำขอ</Link>
          <Link href={acc ? `/assets/${req.asset.id}` : "/"} className="btn">{acc ? "ดูครุภัณฑ์" : "กลับหน้าหลัก"}</Link>
        </div>
      </>
    );
  }

  const pending = req.status === "pending";

  return (
    <>
      <div className="content">
        <div className="desk-2">
          <div className="pad flow">
            <Thread from={req.from.fullName} name={req.from.id === meId ? "คุณ" : req.from.fullName} when={req.createdAtText}>
              {req.reason ? <p className="bubble wide">{req.reason}</p> : null}
              <div className="label-card">
                {label}
                <div className="label-foot">
                  <span className="route">ตอนนี้อยู่ห้อง {req.currentRoomCode}</span>
                  <Link href={`/assets/${req.asset.id}`} className="action">
                    ดูครุภัณฑ์ <Icon name="chevronRight" size={16} />
                  </Link>
                </div>
              </div>
            </Thread>
          </div>
          <div className="pad flow">
            {pending ? (
              <div className="card">
                <div className="compare head">
                  <span />
                  <span>ตอนนี้</span>
                  <span>{role === "recipient" ? "ถ้าคุณรับ" : `เมื่อ${to}กดรับ`}</span>
                </div>
                <div className="compare">
                  <span>ผู้ดูแล</span>
                  <span>{req.from.id === meId ? "คุณ" : from}</span>
                  <b>{req.to.id === meId ? "คุณ" : to}</b>
                </div>
                <div className="compare">
                  <span>ห้อง</span>
                  <span>{req.fromRoomCode}</span>
                  {req.toRoomCode ? <b>{newRoom}</b> : <span>{newRoom} (เหมือนเดิม)</span>}
                </div>
              </div>
            ) : (
              <div className={`alert ${req.status === "accepted" ? "ok" : req.status === "rejected" ? "err" : ""}`} role="status">
                <Icon
                  name={req.status === "accepted" ? "check" : req.status === "rejected" ? "close" : "info"}
                  size={19}
                  color={req.status === "accepted" ? "var(--green)" : req.status === "rejected" ? "var(--red)" : "var(--muted)"}
                />
                <span>
                  {req.status === "accepted" ? (
                    <>
                      <strong>ตอบรับแล้ว</strong>
                      {req.to.id === meId ? "คุณ" : to}รับเมื่อ {req.respondedAtText} ผู้ดูแลใหม่อยู่ห้อง {newRoom}
                    </>
                  ) : req.status === "rejected" ? (
                    <>
                      <strong>ไม่รับ</strong>
                      {req.to.id === meId ? "คุณ" : to}ไม่รับ เพราะ{req.responseReason} ทุกอย่างคงเดิม เครื่องยังอยู่กับ{req.from.id === meId ? "คุณ" : from}ที่ห้อง {req.fromRoomCode}
                    </>
                  ) : (
                    <>
                      <strong>ยกเลิกแล้ว</strong>
                      ผู้ส่งยกเลิกคำขอนี้เมื่อ {req.respondedAtText}
                    </>
                  )}
                  <span className="meta" style={{ display: "block", marginTop: 6 }}>คำขอนี้ปิดแล้ว จึงตอบซ้ำไม่ได้</span>
                </span>
              </div>
            )}

            {pending && role === "sender" ? (
              <div className={`alert ${req.notification?.status === "sent" ? "" : "warn"}`}>
                <Icon name={req.notification?.status === "sent" ? "chat" : "warning"} size={19} color={req.notification?.status === "sent" ? "var(--muted)" : "var(--orange)"} />
                <span>
                  {req.notification?.status === "sent" ? (
                    <><strong className="tone-info">รอ{to}กดรับ</strong>แจ้ง{to}ทาง LINE แล้ว</>
                  ) : (
                    <>
                      <strong>{!req.to.hasLine ? "ผู้รับยังไม่เชื่อม LINE" : "ส่งแจ้งเตือน LINE ไม่สำเร็จ"}</strong>
                      บันทึกคำขอแล้ว ผู้รับยังเห็นคำขอในเมนูคำขอบนเว็บ
                      {req.notification?.error ? <span className="meta" style={{ display: "block" }}>สาเหตุ: {req.notification.error}</span> : null}
                      {resendResult && resendResult.status !== "sent" ? <span className="meta" style={{ display: "block" }}>ลองส่งอีกครั้งแล้ว ยังไม่สำเร็จ</span> : null}
                    </>
                  )}
                </span>
              </div>
            ) : null}
            {resend.error ? <p className="field-error" role="alert" style={{ marginTop: 8 }}>{resend.error.error}</p> : null}
            {errorBox}
          </div>
        </div>
      </div>

      {pending && role === "recipient" ? (
        <div className="actionbar">
          <button type="button" className="btn secondary" onClick={() => { act.setError(null); setSheet("reject"); }}>ไม่รับ</button>
          <button type="button" className="btn" onClick={() => { act.setError(null); setSheet("accept"); }}>รับเครื่องนี้</button>
        </div>
      ) : pending && role === "sender" ? (
        <div className="actionbar">
          <button type="button" className="btn secondary" onClick={() => setSheet("cancel")}>ยกเลิกคำขอ</button>
          {req.notification?.status !== "sent" ? (
            <button type="button" className="btn" onClick={doResend} disabled={resend.pending}>
              {resend.pending ? "กำลังส่ง…" : "ส่งแจ้งเตือนอีกครั้ง"}
            </button>
          ) : null}
        </div>
      ) : (
        <div className="actionbar">
          <Link href="/requests" className="btn secondary">กลับไปคำขอ</Link>
        </div>
      )}

      <Sheet open={sheet === "accept"} onClose={() => setSheet(null)} label="ยืนยันรับครุภัณฑ์">
        <h2>รับ{req.asset.name}?</h2>
        <p className="lead">คุณจะเป็นผู้ดูแลทันที และในระบบเครื่องจะอยู่ห้อง {newRoom} ควรกดรับเมื่อได้เครื่องมาแล้ว</p>
        {act.error ? <p className="field-error" role="alert">{act.error.error}</p> : null}
        <button type="button" className="btn" onClick={accept} disabled={act.pending} aria-busy={act.pending}>
          {act.pending ? "กำลังบันทึก…" : "ยืนยัน รับเครื่องนี้"}
        </button>
        <button type="button" className="btn secondary" onClick={() => setSheet(null)}>ยังไม่รับ</button>
      </Sheet>

      <Sheet open={sheet === "reject"} onClose={() => setSheet(null)} label="ปฏิเสธคำขอ">
        <h2>บอก{from}ว่าทำไมไม่รับ</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "2px 0" }}>
          {REASONS.map((r) => (
            <button key={r} type="button" className="chip" aria-pressed={reason === r} onClick={() => setReason(r)}>
              {r}
            </button>
          ))}
        </div>
        <label className="field">
          <span className="sr-only">เหตุผล</span>
          <textarea
            className="textarea"
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={touched && !reason.trim()}
            style={{ minHeight: 52 }}
          />
        </label>
        {touched && !reason.trim() ? <p className="field-error">กรุณาระบุเหตุผลก่อนดำเนินการต่อ</p> : null}
        {act.error ? <p className="field-error" role="alert">{act.error.error}</p> : null}
        <button type="button" className="btn" onClick={reject} disabled={act.pending} aria-busy={act.pending}>
          {act.pending ? "กำลังส่ง…" : "ส่งคำตอบ"}
        </button>
        <button type="button" className="btn secondary" onClick={() => setSheet(null)}>ยกเลิก</button>
      </Sheet>

      <Sheet open={sheet === "cancel"} onClose={() => setSheet(null)} label="ยกเลิกคำขอส่งต่อ">
        <h2>ยกเลิกคำขอส่งต่อ?</h2>
        <p className="lead">{to}จะตอบคำขอนี้ไม่ได้อีก ครุภัณฑ์ยังอยู่กับคุณที่ห้อง {req.fromRoomCode}</p>
        {act.error ? <p className="field-error" role="alert">{act.error.error}</p> : null}
        <button type="button" className="btn" onClick={cancel} disabled={act.pending}>
          {act.pending ? "กำลังยกเลิก…" : "ยืนยัน ยกเลิกคำขอ"}
        </button>
        <button type="button" className="btn secondary" onClick={() => setSheet(null)}>ไม่ยกเลิก</button>
      </Sheet>
    </>
  );
}
