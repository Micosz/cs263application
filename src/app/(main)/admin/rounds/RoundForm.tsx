"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { usePost } from "@/components/client";
import { Icon } from "@/components/Icon";
import { fromBangkokInput } from "@/lib/bangkok-time";
import { fmtDateTime } from "@/lib/format";

type Values = { name: string; startsAt: string; endsAt: string };

/**
 * ฟอร์มเพิ่ม/แก้ไขรอบทบทวน (ตรวจซ้ำที่ server เสมอ)
 * ช่องวันเวลาเป็นเวลาไทยเสมอ (ค่า "YYYY-MM-DDTHH:mm" แปลงเป็นเวลาจริงที่ server ตาม Asia/Bangkok)
 */
export function RoundForm({
  roundId,
  initial,
  startLocked = false,
}: {
  /** ไม่มี = เพิ่มรอบใหม่ */
  roundId?: number;
  initial?: Values;
  startLocked?: boolean;
}) {
  const router = useRouter();
  const creating = !roundId;
  const [v, setV] = useState<Values>(initial ?? { name: "", startsAt: "", endsAt: "" });
  const [touched, setTouched] = useState(false);
  const [saved, setSaved] = useState(false);
  const post = usePost<{ id: number; changed?: boolean }>();

  const set = <K extends keyof Values>(k: K, val: Values[K]) => {
    setSaved(false);
    setV((p) => ({ ...p, [k]: val }));
  };
  const start = fromBangkokInput(v.startsAt);
  const end = fromBangkokInput(v.endsAt);
  const missing = !v.name.trim() || !start || !end;
  const backwards = !!start && !!end && end <= start;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (missing || backwards) return;
    const r = await post.run(creating ? "/api/admin/rounds" : `/api/admin/rounds/${roundId}`, v);
    if (!r) return;
    if (creating) {
      router.push(`/admin/rounds/${r.id}?created=1`);
    } else {
      setSaved(true);
      router.refresh();
    }
  }

  const fields = (
    <div className="stack" style={{ gap: 14 }}>
      <label className="field">
        <span>ชื่อรอบ</span>
        <input
          className="input"
          value={v.name}
          onChange={(e) => set("name", e.target.value)}
          autoComplete="off"
          placeholder="เช่น รอบ 1/2570"
          maxLength={100}
          aria-invalid={touched && !v.name.trim()}
        />
      </label>
      <label className="field">
        <span>เริ่ม (เวลาไทย)</span>
        <input
          className="input"
          type="datetime-local"
          value={v.startsAt}
          onChange={(e) => set("startsAt", e.target.value)}
          disabled={startLocked}
          aria-invalid={touched && !start}
          aria-describedby={startLocked ? "start-locked" : undefined}
        />
      </label>
      {startLocked ? (
        <p className="note" id="start-locked" style={{ margin: "-6px 4px 0", fontSize: 14 }}>
          <Icon name="info" size={18} />
          <span>รอบนี้เริ่มแล้ว เปลี่ยนวันเวลาเริ่มไม่ได้ ถ้าต้องการปิดรอบก่อนกำหนดให้แก้วันเวลาปิดรอบ</span>
        </p>
      ) : null}
      <label className="field">
        <span>ปิดรอบ (เวลาไทย)</span>
        <input
          className="input"
          type="datetime-local"
          value={v.endsAt}
          onChange={(e) => set("endsAt", e.target.value)}
          aria-invalid={touched && (!end || backwards)}
        />
      </label>
      {start && end && !backwards ? (
        <p className="note" style={{ margin: "-2px 4px 0", fontSize: 14 }} aria-live="polite">
          <Icon name="clock" size={18} />
          <span>
            เปิดตั้งแต่ {fmtDateTime(start)} และปิดเมื่อถึง {fmtDateTime(end)}
          </span>
        </p>
      ) : null}
      {touched && missing ? <p className="field-error">กรอกชื่อรอบ และเลือกวันเวลาเริ่มกับวันเวลาปิดรอบ</p> : null}
      {backwards ? <p className="field-error">วันเวลาปิดรอบต้องอยู่หลังวันเวลาเริ่ม</p> : null}
      {post.error ? (
        <p className="field-error" role="alert">
          {post.error.error}
        </p>
      ) : null}
      {saved ? (
        <p className="tone-ok" role="status" style={{ margin: "0 4px", fontWeight: 600, display: "flex", gap: 6, alignItems: "center" }}>
          <Icon name="check" size={18} stroke={2.4} /> บันทึกแล้ว
        </p>
      ) : null}
    </div>
  );

  if (creating) {
    return (
      <form onSubmit={submit} noValidate style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ flex: 1, padding: "16px 16px 0" }}>
          {fields}
          <ul className="bullets">
            <li>
              <Icon name="info" size={18} />
              <span>ช่วงเวลาห้ามซ้อนกับรอบอื่น รอบถัดไปเริ่มเวลาเดียวกับที่รอบก่อนปิดได้</span>
            </li>
            <li>
              <Icon name="chat" size={18} />
              <span>
                เมื่อถึงเวลาเริ่ม ระบบแจ้งผู้รับผิดชอบทาง LINE อัตโนมัติ (ถ้าตั้งงานรายวันไว้) หรือกดส่งเองได้ที่หน้ารอบ
              </span>
            </li>
          </ul>
        </div>
        <div className="actionbar">
          <button type="submit" className="btn" disabled={post.pending}>
            {post.pending ? "กำลังเพิ่ม…" : "เพิ่มรอบทบทวน"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="card pad16">
      {fields}
      <button type="submit" className="btn block" style={{ marginTop: 16 }} disabled={post.pending}>
        {post.pending ? "กำลังบันทึก…" : "บันทึกการแก้ไข"}
      </button>
    </form>
  );
}
