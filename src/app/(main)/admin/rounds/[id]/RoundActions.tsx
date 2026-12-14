"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Sheet, usePost } from "@/components/client";
import { Icon } from "@/components/Icon";

type Kind = "opened" | "reminder";
type Summary = { recipients: number; sent: number; failed: number; skipped: number; alreadySent: number };

const COPY: Record<Kind, { button: string; title: string; lead: (n: number) => string }> = {
  opened: {
    button: "ส่งแจ้งเตือนเปิดรอบ",
    title: "ส่งแจ้งเตือนเปิดรอบทาง LINE?",
    lead: (n) =>
      `ส่งถึงผู้รับผิดชอบครุภัณฑ์ ${n} คน พร้อมปุ่ม “เริ่มทบทวน” คนที่ได้รับแล้วจะไม่ได้รับซ้ำ ` +
      "คนที่ยังไม่เชื่อม LINE หรือปิดการแจ้งเตือนรอบทบทวนไว้จะถูกบันทึกว่าข้าม พร้อมเหตุผล",
  },
  reminder: {
    button: "เตือนคนที่ยังไม่ครบ",
    title: "เตือนคนที่ยังทบทวนไม่ครบ?",
    lead: (n) =>
      `ส่งถึงผู้รับผิดชอบที่ยังเหลือรายการไม่ได้ทบทวน ${n} คน พร้อมจำนวนที่เหลือ ` +
      "เตือนได้คนละครั้งต่อรอบ คนที่ได้รับแล้วจะไม่ได้รับซ้ำ",
  },
};

/** ปุ่มส่งแจ้งเตือนของรอบที่เปิดอยู่ (กดซ้ำได้ ระบบส่งเฉพาะคนที่ยังไม่ได้รับ และลองใหม่ให้คนที่ส่งไม่สำเร็จ) */
export function RoundNotifyActions({
  roundId,
  candidates,
  messagingConfigured,
}: {
  roundId: number;
  candidates: Record<Kind, number>;
  messagingConfigured: boolean;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind | null>(null);
  const [result, setResult] = useState<Summary | null>(null);
  const post = usePost<Summary>();
  const resetError = post.setError;

  const close = useCallback(() => {
    setKind(null);
    setResult(null);
    resetError(null);
    router.refresh();
  }, [router, resetError]);

  return (
    <>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", padding: "0 16px 16px" }}>
        <button type="button" className="btn secondary sm" onClick={() => setKind("opened")}>
          <Icon name="chat" size={18} /> {COPY.opened.button}
        </button>
        <button
          type="button"
          className="btn secondary sm"
          onClick={() => setKind("reminder")}
          disabled={candidates.reminder === 0}
        >
          <Icon name="bell" size={18} /> {COPY.reminder.button}
        </button>
      </div>

      <Sheet open={kind !== null} onClose={close} label={kind ? COPY[kind].title : "ส่งแจ้งเตือน"}>
        {kind && result ? (
          <>
            <h2>ส่งแจ้งเตือนแล้ว</h2>
            <p className="lead">
              ผู้รับ {result.recipients} คน: ส่งสำเร็จ {result.sent}, ส่งไม่สำเร็จ {result.failed}, ข้าม {result.skipped}
              {result.alreadySent ? `, ได้รับไปแล้วก่อนหน้า ${result.alreadySent}` : ""}
            </p>
            {result.failed || result.skipped ? (
              <p className="note" style={{ margin: "0 0 6px", fontSize: 14 }}>
                <Icon name="info" size={18} />
                <span>ดูเหตุผลของแต่ละคนได้ในหัวข้อผลการส่งแจ้งเตือน กดส่งอีกครั้งภายหลังได้ ระบบจะลองใหม่เฉพาะคนที่ยังไม่ได้รับ</span>
              </p>
            ) : null}
            <button type="button" className="btn" onClick={close}>
              เสร็จแล้ว
            </button>
          </>
        ) : kind ? (
          <>
            <h2>{COPY[kind].title}</h2>
            <p className="lead">{COPY[kind].lead(candidates[kind])}</p>
            {!messagingConfigured ? (
              <div className="alert warn" role="note" style={{ margin: "0 0 4px" }}>
                <Icon name="warning" size={19} color="var(--orange)" />
                <span>
                  <strong>ยังไม่ได้ตั้งค่า LINE Messaging API</strong>ระบบจะบันทึกทุกคนว่าข้าม (ยังไม่ส่งจริง) ตั้งค่าแล้วกดส่งอีกครั้งได้
                </span>
              </div>
            ) : null}
            {post.error ? <p className="field-error" role="alert">{post.error.error}</p> : null}
            <button
              type="button"
              className="btn"
              disabled={post.pending}
              onClick={async () => {
                const r = await post.run(`/api/admin/rounds/${roundId}/notify`, { kind });
                if (r) setResult(r);
              }}
            >
              {post.pending ? "กำลังส่ง…" : "ส่งแจ้งเตือน"}
            </button>
            <button type="button" className="btn secondary" onClick={close}>
              ยกเลิก
            </button>
          </>
        ) : null}
      </Sheet>
    </>
  );
}

/** ลบรอบที่ยังไม่เริ่ม (ยังไม่มีผลทบทวนและแจ้งเตือน) */
export function DeleteRound({ roundId, name }: { roundId: number; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const post = usePost();
  return (
    <>
      <button type="button" className="btn secondary sm block danger-text" onClick={() => setOpen(true)}>
        ลบรอบนี้
      </button>
      <Sheet open={open} onClose={close} label="ลบรอบทบทวน">
        <h2>ลบ “{name}”?</h2>
        <p className="lead">รอบนี้ยังไม่เริ่มและยังไม่มีผลทบทวน ลบแล้วกู้คืนไม่ได้ (การลบจะถูกบันทึกไว้)</p>
        {post.error ? <p className="field-error" role="alert">{post.error.error}</p> : null}
        <button
          type="button"
          className="btn"
          disabled={post.pending}
          onClick={async () => {
            if (await post.run(`/api/admin/rounds/${roundId}/delete`)) {
              router.replace("/admin/rounds");
              router.refresh();
            }
          }}
        >
          ลบรอบ
        </button>
        <button type="button" className="btn secondary" onClick={close}>
          ไม่ลบ
        </button>
      </Sheet>
    </>
  );
}
