"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Thread } from "@/components/bits";
import { Sheet, usePost } from "@/components/client";
import { Icon } from "@/components/Icon";

export type IncomingProps = {
  id: string;
  from: string;
  fromName: string;
  createdAt: string;
  createdAtText: string;
  reason: string;
  assetName: string;
  /** ฉลากครุภัณฑ์ที่ render จาก server */
  label: ReactNode;
  fromRoomCode: string;
  toRoomCode: string | null;
};

/** คำขอที่รอคุณตอบ กดรับได้ทันทีจากหน้ารายการ (ยืนยันอีกชั้น) */
export function IncomingCard(r: IncomingProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const act = usePost();
  const room = r.toRoomCode ?? r.fromRoomCode;

  async function accept() {
    const res = await act.run(`/api/transfers/${r.id}/accept`);
    if (res) {
      setOpen(false);
      router.replace(`/requests?accepted=${r.id}`, { scroll: false });
      router.refresh();
    }
  }

  return (
    <Thread from={r.from} name={r.fromName} when={r.createdAtText} dateTime={r.createdAt}>
      {r.reason ? <p className="bubble">{r.reason}</p> : null}
      <div className="label-card">
        {r.label}
        <div className="label-foot">
          <span className="route">
            {r.toRoomCode ? (
              <>
                ห้อง {r.fromRoomCode}
                <Icon name="arrowRight" size={16} />
                <span className="sr-only">ไปยัง</span>
                ห้อง {r.toRoomCode}
              </>
            ) : (
              `อยู่ห้อง ${r.fromRoomCode} เหมือนเดิม`
            )}
          </span>
          <Link href={`/requests/${r.id}`} className="link-btn">รายละเอียด</Link>
        </div>
        <div className="label-actions">
          <Link href={`/requests/${r.id}`} className="btn secondary sm">ไม่รับ</Link>
          <button type="button" className="btn sm" onClick={() => { act.setError(null); setOpen(true); }}>รับเครื่องนี้</button>
        </div>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} label="ยืนยันรับครุภัณฑ์">
        <h2>รับ{r.assetName}?</h2>
        <p className="lead">คุณจะเป็นผู้ดูแลทันที และในระบบเครื่องจะอยู่ห้อง {room} ควรกดรับเมื่อได้เครื่องมาแล้ว</p>
        {act.error ? <p className="field-error" role="alert">{act.error.error}</p> : null}
        <button type="button" className="btn" onClick={accept} disabled={act.pending}>
          {act.pending ? "กำลังบันทึก…" : "ยืนยัน รับเครื่องนี้"}
        </button>
        <button type="button" className="btn secondary" onClick={() => setOpen(false)}>ยังไม่รับ</button>
      </Sheet>
    </Thread>
  );
}
