"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { Avatar, TopBar } from "@/components/bits";
import { Sheet, useIdempotencyKey, usePost, useRefresh } from "@/components/client";
import { Icon } from "@/components/Icon";
import { RoomBadge } from "@/components/RoomSign";

type Person = { id: string; fullName: string; position: string; avatarBg: string; avatarFg: string; hasLine: boolean };
type RoomOpt = { id: number; code: string; name: string; n: number };
type Mode = "room" | "person" | "both";

export type ManageProps = {
  me: { id: string; fullName: string; avatarBg: string; avatarFg: string };
  asset: { id: string; roomId: number; roomCode: string };
  /** ฉลากครุภัณฑ์ที่ render จาก server */
  label: ReactNode;
  people: Person[];
  rooms: RoomOpt[];
  pending: { id: string; toName: string; createdAtText: string } | null;
  initialMode: Mode;
};

type TransferResult = {
  duplicate: boolean;
  request: { id: string; code: string; createdAtText: string };
  notification: { status: string; error: string | null } | null;
};

const first = (s: string) => s.split(" ")[0] ?? s;

export function ManageFlow(p: ManageProps) {
  const refresh = useRefresh();
  const key = useIdempotencyKey();
  const [mode, setMode] = useState<Mode>(p.initialMode);
  const [personId, setPersonId] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [picker, setPicker] = useState<"person" | "room" | null>(null);
  const [step, setStep] = useState<"form" | "review" | "done">("form");
  const [touched, setTouched] = useState(false);
  const [moved, setMoved] = useState<{ from: string; to: string } | null>(null);
  const [sent, setSent] = useState<TransferResult | null>(null);
  const [askCancel, setAskCancel] = useState(false);
  const post = usePost<TransferResult & { roomId: number }>();
  const cancelPost = usePost();

  const person = p.people.find((x) => x.id === personId) ?? null;
  const room = p.rooms.find((x) => x.id === roomId) ?? null;
  const needPerson = mode !== "room";
  const needRoom = mode !== "person";
  const missing = {
    person: needPerson && !person,
    room: needRoom && !room,
    reason: !reason.trim(),
  };
  const valid = !missing.person && !missing.room && !missing.reason;
  const pname = person ? first(person.fullName) : "ผู้รับ";

  const note =
    mode === "room"
      ? "ย้ายห้องมีผลทันที ไม่ต้องรอใครกดรับ คุณยังเป็นผู้ดูแลเหมือนเดิม"
      : mode === "person"
        ? `${pname}ต้องกดรับก่อน ระหว่างรอคุณยังเป็นผู้ดูแลอยู่`
        : `${pname}ต้องกดรับก่อน ระหว่างรอคุณยังเป็นผู้ดูแล และเครื่องยังอยู่ห้อง ${p.asset.roomCode}`;

  async function submit() {
    if (mode === "room") {
      const r = await post.run(`/api/assets/${p.asset.id}/move`, {
        toRoomId: roomId,
        reason,
        idempotencyKey: key,
      });
      if (r) {
        setMoved({ from: p.asset.roomCode, to: room!.code });
        setStep("done");
        refresh();
      }
    } else {
      const r = await post.run(`/api/transfers`, {
        assetId: p.asset.id,
        toUserId: personId,
        toRoomId: mode === "both" ? roomId : null,
        reason,
        idempotencyKey: key,
      });
      if (r) {
        setSent(r);
        setStep("done");
        refresh();
      }
    }
  }

  async function cancelPending() {
    if (!p.pending) return;
    const r = await cancelPost.run(`/api/transfers/${p.pending.id}/cancel`);
    if (r) {
      setAskCancel(false);
      refresh();
    }
  }

  const assetCard = (
    <div className="label-card">
      {p.label}
      <div className="label-foot">
        <span className="route">อยู่ห้อง {p.asset.roomCode} คุณเป็นผู้ดูแล</span>
      </div>
    </div>
  );

  /* ---------------- ผลหลังบันทึก ---------------- */
  if (step === "done") {
    const n = sent?.notification;
    const lineOk = n?.status === "sent";
    return (
      <>
        <TopBar title={mode === "room" ? "ย้ายห้อง" : "ตรวจสอบก่อนส่ง"} back={`/assets/${p.asset.id}`} />
        <div className="content narrow">
          <div className="done" role="status">
            <h2>
              <Icon name="check" size={26} stroke={2.8} color="var(--green)" />
              {mode === "room" ? "ย้ายห้องแล้ว" : "ส่งคำขอแล้ว"}
            </h2>
            {mode === "room" ? (
              <p>
                เปลี่ยนห้องจาก {moved?.from} เป็น {moved?.to} และบันทึกประวัติแล้ว คุณยังเป็นผู้ดูแลเหมือนเดิม
              </p>
            ) : lineOk ? (
              <p>แจ้ง{pname}ทาง LINE แล้ว เมื่อ{pname}ตอบ คุณจะได้รับแจ้งทาง LINE เช่นกัน</p>
            ) : (
              <p>ระหว่างรอ ห้องและผู้รับผิดชอบยังเป็นแบบเดิม</p>
            )}
            {mode !== "room" && !lineOk ? (
              <div className="alert warn" style={{ marginBottom: 14 }}>
                <Icon name="warning" size={19} color="var(--orange)" />
                <span>
                  <strong>{person && !person.hasLine ? "ผู้รับยังไม่เชื่อม LINE" : "ส่งแจ้งเตือน LINE ไม่สำเร็จ"}</strong>
                  บันทึกคำขอแล้ว ผู้รับยังเห็นคำขอในเมนูคำขอบนเว็บ
                  {n?.error ? <span className="meta" style={{ display: "block", marginTop: 2 }}>สาเหตุ: {n.error}</span> : null}
                </span>
              </div>
            ) : null}
            <div className="label-card">
              {p.label}
              <div className="label-foot">
                {mode === "room" ? (
                  <span className="status-line tone-ok">
                    <Icon name="check" size={18} stroke={2.4} />
                    อยู่ห้อง {moved?.to} คุณเป็นผู้ดูแล
                  </span>
                ) : (
                  <span className="status-line tone-info">
                    <Icon name="clock" size={18} stroke={2.2} />
                    รอ{pname}กดรับ
                  </span>
                )}
              </div>
            </div>
            {sent ? (
              <p className="meta" style={{ marginTop: 12 }}>
                เลขที่คำขอ <span className="mono">{sent.request.code}</span> ส่งเมื่อ {sent.request.createdAtText}
              </p>
            ) : null}
          </div>
        </div>
        <div className="actionbar">
          {mode === "room" ? (
            <Link href={`/assets/${p.asset.id}`} className="btn secondary">ดูครุภัณฑ์</Link>
          ) : (
            <Link href="/requests?tab=out" className="btn secondary">ดูคำขอของฉัน</Link>
          )}
          <Link href="/" className="btn">กลับหน้าหลัก</Link>
        </div>
      </>
    );
  }

  /* ---------------- ตรวจสอบก่อนส่ง ---------------- */
  if (step === "review") {
    const after = mode === "room" ? "หลังย้าย" : `เมื่อ${pname}กดรับ`;
    return (
      <>
        <header className="topbar">
          <button type="button" className="icon-btn" aria-label="ย้อนกลับ" onClick={() => setStep("form")}>
            <Icon name="back" stroke={2.2} />
          </button>
          <h1>{mode === "room" ? "ตรวจสอบก่อนย้าย" : "ตรวจสอบก่อนส่ง"}</h1>
        </header>
        <div className="content narrow pad flow">
          {assetCard}
          <div className="card" style={{ marginTop: 12 }}>
            <div className="compare head"><span /><span>ตอนนี้</span><span>{after}</span></div>
            <div className="compare">
              <span>ผู้ดูแล</span>
              <span><Avatar person={p.me} size={28} />คุณ</span>
              {mode === "room" ? (
                <span><Avatar person={p.me} size={28} />คุณ (เหมือนเดิม)</span>
              ) : (
                <b><Avatar person={person!} size={28} />{pname}</b>
              )}
            </div>
            <div className="compare">
              <span>ห้อง</span>
              <span>{p.asset.roomCode}</span>
              {needRoom ? <b>{room!.code}</b> : <span>{p.asset.roomCode} (เหมือนเดิม)</span>}
            </div>
          </div>
          <div className="card pad16" style={{ marginTop: 12 }}>
            <span className="meta">เหตุผล</span>
            <p style={{ whiteSpace: "pre-wrap" }}>{reason.trim()}</p>
          </div>
          <ul className="bullets">
            {mode === "room" ? (
              <>
                <li><Icon name="check" size={18} color="var(--muted)" />เปลี่ยนห้องจาก {p.asset.roomCode} เป็น {room!.code} และบันทึกประวัติทันที ไม่ต้องรอตอบรับ</li>
                <li><Icon name="info" size={18} color="var(--muted)" />คุณยังเป็นผู้ดูแลเหมือนเดิม</li>
              </>
            ) : (
              <>
                <li>
                  <Icon name="chat" size={18} color="var(--muted)" />
                  {person!.hasLine ? `${pname}จะได้รับแจ้งเตือนทาง LINE ทันที` : `${pname}ยังไม่เชื่อม LINE จะไม่ได้รับแจ้งเตือน แต่เปิดคำขอในเว็บได้`}
                </li>
                <li><Icon name="clock" size={18} color="var(--muted)" />ระหว่างรอ คุณยังเป็นผู้ดูแล และเครื่องยังอยู่ห้อง {p.asset.roomCode}</li>
                <li><Icon name="info" size={18} color="var(--muted)" />ถ้า{pname}ไม่รับ ทุกอย่างจะคงเดิม</li>
              </>
            )}
          </ul>
          {post.error ? (
            <div className="alert err" role="alert">
              <Icon name="warning" size={19} color="var(--red)" />
              <span><strong>ทำรายการไม่สำเร็จ</strong>{post.error.error}</span>
            </div>
          ) : null}
        </div>
        <div className="actionbar">
          <button type="button" className="btn" onClick={submit} disabled={post.pending} aria-busy={post.pending}>
            <Icon name="arrowRight" size={19} color="#fff" />
            {post.pending ? "กำลังบันทึก…" : mode === "room" ? "ยืนยันย้ายห้อง" : "ส่งคำขอ"}
          </button>
        </div>
      </>
    );
  }

  /* ---------------- ฟอร์มย้าย / ส่งต่อ ---------------- */
  return (
    <>
      <TopBar title="ย้าย / ส่งต่อ" back={`/assets/${p.asset.id}`} />
      <div className="content narrow pad flow">
        {assetCard}

        {p.pending ? (
          <div className="alert">
            <Icon name="clock" size={19} color="var(--blue)" />
            <span style={{ flex: 1 }}>
              <strong className="tone-info">รอ{first(p.pending.toName)}กดรับ</strong>
              ส่งคำขอเมื่อ {p.pending.createdAtText} ต้องยกเลิกคำขอนี้ก่อนจึงย้ายหรือส่งต่อใหม่ได้
              <span style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <Link href={`/requests/${p.pending.id}`} className="btn secondary sm">ดูคำขอ</Link>
                <button type="button" className="btn secondary sm" onClick={() => setAskCancel(true)}>ยกเลิกคำขอ</button>
              </span>
            </span>
          </div>
        ) : (
          <>
            <h2 className="section-title">ต้องการเปลี่ยนอะไร</h2>
            <div role="radiogroup" aria-label="ต้องการเปลี่ยนอะไร" className="seg choice">
              {(
                [
                  ["room", "ย้ายห้อง"],
                  ["person", "ส่งต่อ"],
                  ["both", "ทั้งสองอย่าง"],
                ] as const
              ).map(([id, label]) => (
                <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => setMode(id)}>
                  {label}
                </button>
              ))}
            </div>

            <div className="card" style={{ marginTop: 16 }}>
              {needPerson ? (
                <button type="button" className="pick-row" onClick={() => setPicker("person")} aria-label={person ? `ส่งต่อให้ ${person.fullName} แตะเพื่อเปลี่ยน` : "เลือกผู้ดูแลคนใหม่"}>
                  {person ? <Avatar person={person} size={40} /> : <span className="pick-blank"><Icon name="user" size={18} /></span>}
                  <span className="kv-main">
                    <span className="sub muted">ส่งต่อให้</span>
                    <b>{person ? person.fullName : "เลือกผู้ดูแลคนใหม่"}</b>
                  </span>
                  <span className="meta">{person ? "เปลี่ยน" : "เลือก"}</span>
                  <Icon name="chevronRight" size={18} color="var(--muted)" />
                </button>
              ) : null}
              {needRoom ? (
                <button type="button" className="pick-row" onClick={() => setPicker("room")} aria-label={room ? `ย้ายไปห้อง ${room.code} แตะเพื่อเปลี่ยน` : "เลือกห้อง"}>
                  {room ? <RoomBadge code={room.code} /> : <span className="pick-blank"><Icon name="pin" size={18} /></span>}
                  <span className="kv-main">
                    <span className="sub muted">ย้ายไปห้อง</span>
                    <b>{room ? room.name || `ห้อง ${room.code}` : "เลือกห้อง"}</b>
                  </span>
                  <span className="meta">{room ? "เปลี่ยน" : "เลือก"}</span>
                  <Icon name="chevronRight" size={18} color="var(--muted)" />
                </button>
              ) : null}
            </div>
            {touched && (missing.person || missing.room) ? (
              <p className="field-error" style={{ marginTop: 8 }}>
                {missing.person ? "กรุณาเลือกผู้ดูแลคนใหม่" : "กรุณาเลือกห้องปลายทาง"}
              </p>
            ) : null}

            <label className="field" style={{ marginTop: 18 }}>
              <span>เหตุผล</span>
              <textarea
                className="textarea"
                value={reason}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
                placeholder="เช่น ย้ายไปใช้ในงานบริการ ห้อง 213"
                aria-invalid={touched && missing.reason}
                aria-describedby="reason-err"
              />
              {touched && missing.reason ? (
                <span id="reason-err" className="field-error">กรุณาระบุเหตุผลก่อนดำเนินการต่อ</span>
              ) : null}
            </label>
            <p className="note" style={{ margin: "12px 0 0" }}>
              <Icon name="info" size={18} color="var(--muted)" />
              <span>{note}</span>
            </p>
          </>
        )}
      </div>

      {p.pending ? null : (
        <div className="actionbar">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setTouched(true);
              if (valid) {
                post.setError(null);
                setStep("review");
              }
            }}
          >
            {mode === "room" ? "ตรวจสอบแล้วย้าย" : "ตรวจสอบก่อนส่ง"}
          </button>
        </div>
      )}

      <PickPerson
        open={picker === "person"}
        people={p.people}
        value={personId}
        onClose={() => setPicker(null)}
        onPick={(id) => {
          setPersonId(id);
          setPicker(null);
        }}
      />
      <PickRoom
        open={picker === "room"}
        rooms={p.rooms}
        currentId={p.asset.roomId}
        value={roomId}
        onClose={() => setPicker(null)}
        onPick={(id) => {
          setRoomId(id);
          setPicker(null);
        }}
      />
      <Sheet open={askCancel} onClose={() => setAskCancel(false)} label="ยกเลิกคำขอส่งต่อ">
        <h2>ยกเลิกคำขอส่งต่อ?</h2>
        <p className="lead">{p.pending ? `${first(p.pending.toName)}จะตอบคำขอนี้ไม่ได้อีก ครุภัณฑ์ยังอยู่กับคุณที่ห้อง ${p.asset.roomCode}` : ""}</p>
        {cancelPost.error ? <p className="field-error" role="alert">{cancelPost.error.error}</p> : null}
        <button type="button" className="btn" onClick={cancelPending} disabled={cancelPost.pending}>
          {cancelPost.pending ? "กำลังยกเลิก…" : "ยืนยัน ยกเลิกคำขอ"}
        </button>
        <button type="button" className="btn secondary" onClick={() => setAskCancel(false)}>ไม่ยกเลิก</button>
      </Sheet>
    </>
  );
}

/* ---------------- เลือกผู้ดูแลคนใหม่ ---------------- */
function PickPerson({
  open,
  people,
  value,
  onClose,
  onPick,
}: {
  open: boolean;
  people: Person[];
  value: string | null;
  onClose: () => void;
  onPick: (id: string) => void;
}) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(value);
  const list = useMemo(
    () => people.filter((x) => !q.trim() || `${x.fullName} ${x.position}`.toLowerCase().includes(q.trim().toLowerCase())),
    [people, q],
  );
  const chosen = people.find((x) => x.id === sel);
  return (
    <Sheet open={open} onClose={onClose} label="เลือกผู้ดูแลคนใหม่" full>
      <div className="picker">
        <header className="topbar">
          <button type="button" className="icon-btn" aria-label="ปิด" onClick={onClose}><Icon name="close" stroke={2.2} /></button>
          <h1>เลือกผู้ดูแลคนใหม่</h1>
        </header>
        <div className="picker-body">
          <label className="search">
            <Icon name="search" size={19} color="var(--ink)" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อหรือตำแหน่ง" aria-label="ค้นหาชื่อหรือตำแหน่ง" />
          </label>
          <h2 className="section-title">บุคลากรในสาขา {people.length} คน</h2>
          <div role="radiogroup" aria-label="ผู้ดูแลคนใหม่" className="list">
            {list.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={sel === x.id} className="pick-row" onClick={() => setSel(x.id)}>
                <Avatar person={x} size={44} />
                <span className="kv-main">
                  <b>{x.fullName}</b>
                  <span className="sub muted">{x.position}</span>
                  {!x.hasLine ? (
                    <span className="sub tone-warn">ยังไม่เชื่อม LINE จะไม่ได้รับแจ้งเตือน</span>
                  ) : null}
                </span>
                {sel === x.id ? <Icon name="check" size={22} stroke={2.6} color="var(--red)" /> : null}
              </button>
            ))}
            {!list.length ? <p className="empty">ไม่พบ “{q}”</p> : null}
          </div>
        </div>
        <div className="actionbar">
          <button type="button" className="btn" disabled={!chosen} onClick={() => chosen && onPick(chosen.id)}>
            {chosen ? `เลือก${first(chosen.fullName)}` : "เลือกผู้ดูแลคนใหม่"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

/* ---------------- เลือกห้อง ---------------- */
function PickRoom({
  open,
  rooms,
  currentId,
  value,
  onClose,
  onPick,
}: {
  open: boolean;
  rooms: RoomOpt[];
  currentId: number;
  value: number | null;
  onClose: () => void;
  onPick: (id: number) => void;
}) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<number | null>(value);
  const list = rooms.filter((r) => !q.trim() || `${r.code} ${r.name}`.toLowerCase().includes(q.trim().toLowerCase()));
  const chosen = rooms.find((r) => r.id === sel);
  return (
    <Sheet open={open} onClose={onClose} label="ย้ายไปห้องไหน" full>
      <div className="picker">
        <header className="topbar">
          <button type="button" className="icon-btn" aria-label="ปิด" onClick={onClose}><Icon name="close" stroke={2.2} /></button>
          <h1>ย้ายไปห้องไหน</h1>
        </header>
        <div className="picker-body">
          <label className="search">
            <Icon name="search" size={19} color="var(--ink)" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาเลขห้อง" aria-label="ค้นหาเลขห้อง" inputMode="search" />
          </label>
          <h2 className="section-title">ห้องในสาขา</h2>
          <div role="radiogroup" aria-label="ห้องปลายทาง" className="list">
            {list.map((r) => {
              const cur = r.id === currentId;
              return (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={sel === r.id}
                  aria-disabled={cur}
                  className="pick-row"
                  onClick={() => !cur && setSel(r.id)}
                >
                  <RoomBadge code={r.code} />
                  <span className="kv-main">
                    <b>{cur ? "ห้องที่เครื่องนี้อยู่ตอนนี้" : r.name || `ห้อง ${r.code}`}</b>
                    <span className="sub muted">{cur ? "ห้องปัจจุบัน" : `มีครุภัณฑ์ ${r.n} รายการ`}</span>
                  </span>
                  {sel === r.id ? <Icon name="check" size={22} stroke={2.6} color="var(--red)" /> : null}
                </button>
              );
            })}
            {!list.length ? <p className="empty">ไม่พบห้อง “{q}”</p> : null}
          </div>
        </div>
        <div className="actionbar">
          <button type="button" className="btn" disabled={!chosen} onClick={() => chosen && onPick(chosen.id)}>
            {chosen ? `เลือกห้อง ${chosen.code}` : "เลือกห้อง"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
