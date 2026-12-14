"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Sheet, useIdempotencyKey, usePost } from "@/components/client";
import { Icon } from "@/components/Icon";
import { RoomSelect, UserSelect, type RoomOption, type UserOption } from "../AssetForm";

type Asset = { id: string; code: string; name: string; roomId: number; roomCode: string; custodianId: string; custodianName: string };
type Kind = "move" | "reassign" | "dispose" | "cancel";

/**
 * การกระทำของผู้ดูแลระบบกับครุภัณฑ์หนึ่งชิ้น
 * ย้ายห้อง/เปลี่ยนผู้รับผิดชอบบันทึกลงประวัติครุภัณฑ์ (ต้องใส่เหตุผล) ทำไม่ได้ระหว่างมีคำขอส่งต่อที่รอตอบ
 */
export function AssetActions({
  asset,
  rooms,
  users,
  pending,
}: {
  asset: Asset;
  rooms: RoomOption[];
  users: UserOption[];
  pending: { toName: string } | null;
}) {
  const [open, setOpen] = useState<Kind | null>(null);
  // เปิดใหม่ทุกครั้ง = ฟอร์มใหม่ + รหัสรายการใหม่ (กันกดซ้ำในครั้งเดียวกันเท่านั้น)
  const [round, setRound] = useState(0);
  const close = useCallback(() => setOpen(null), []);
  const show = (k: Kind) => {
    setRound((n) => n + 1);
    setOpen(k);
  };
  const blocked = !!pending;

  return (
    <>
      {pending ? (
        <div className="alert" role="note" style={{ margin: "0 16px 12px" }}>
          <Icon name="clock" size={19} color="#1F6A8A" />
          <span>
            <strong className="tone-info">มีคำขอส่งต่อให้{pending.toName}ที่รอตอบรับ</strong>
            ย้ายห้อง เปลี่ยนผู้รับผิดชอบ หรือจำหน่ายออกได้หลังคำขอนี้ถูกตอบหรือยกเลิก
          </span>
        </div>
      ) : null}
      <div className="admin-actions">
        <button type="button" className="btn secondary sm" disabled={blocked} onClick={() => show("move")}>
          <Icon name="pin" size={18} /> ย้ายห้อง
        </button>
        <button type="button" className="btn secondary sm" disabled={blocked} onClick={() => show("reassign")}>
          <Icon name="user" size={18} /> เปลี่ยนผู้รับผิดชอบ
        </button>
        {pending ? (
          <button type="button" className="btn secondary sm" onClick={() => show("cancel")}>
            ยกเลิกคำขอส่งต่อ
          </button>
        ) : null}
        <button type="button" className="btn secondary sm danger-text" disabled={blocked} onClick={() => show("dispose")}>
          จำหน่ายออก
        </button>
      </div>
      {open === "move" ? <MoveSheet key={round} asset={asset} rooms={rooms} onClose={close} /> : null}
      {open === "reassign" ? <ReassignSheet key={round} asset={asset} users={users} onClose={close} /> : null}
      {open === "dispose" ? <DisposeSheet key={round} asset={asset} onClose={close} /> : null}
      {open === "cancel" && pending ? <CancelSheet key={round} asset={asset} toName={pending.toName} onClose={close} /> : null}
    </>
  );
}

function ReasonField({ value, onChange, invalid, placeholder }: { value: string; onChange: (v: string) => void; invalid: boolean; placeholder: string }) {
  return (
    <label className="field">
      <span>เหตุผล (บันทึกในประวัติ)</span>
      <textarea
        className="textarea"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={500}
        aria-invalid={invalid}
      />
    </label>
  );
}

function useDone(onClose: () => void) {
  const router = useRouter();
  return () => {
    onClose();
    router.refresh();
  };
}

function MoveSheet({ asset, rooms, onClose }: { asset: Asset; rooms: RoomOption[]; onClose: () => void }) {
  const done = useDone(onClose);
  const key = useIdempotencyKey();
  const post = usePost();
  const [roomId, setRoomId] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const missing = !roomId || !reason.trim();
  return (
    <Sheet open onClose={onClose} label="ย้ายห้อง">
      <h2>ย้าย {asset.name} ไปห้องอื่น</h2>
      <p className="lead">ตอนนี้อยู่ห้อง {asset.roomCode} ผู้ดูแลคงเดิม ({asset.custodianName}) บันทึกในประวัติว่าผู้ดูแลระบบเป็นผู้ย้าย</p>
      <label className="field">
        <span>ห้องใหม่</span>
        <RoomSelect rooms={rooms} value={roomId} onChange={setRoomId} invalid={touched && !roomId} exclude={asset.roomId} />
      </label>
      <ReasonField value={reason} onChange={setReason} invalid={touched && !reason.trim()} placeholder="เช่น ปรับปรุงห้อง 304 ย้ายเครื่องไปไว้ชั่วคราว" />
      {touched && missing ? <p className="field-error">เลือกห้องใหม่และระบุเหตุผล</p> : null}
      {post.error ? <p className="field-error" role="alert">{post.error.error}</p> : null}
      <button
        type="button"
        className="btn"
        disabled={post.pending}
        onClick={async () => {
          setTouched(true);
          if (missing) return;
          if (await post.run(`/api/admin/assets/${asset.id}/move`, { toRoomId: roomId, reason, idempotencyKey: key })) done();
        }}
      >
        {post.pending ? "กำลังบันทึก…" : "ยืนยันย้ายห้อง"}
      </button>
      <button type="button" className="btn secondary" onClick={onClose}>
        ยกเลิก
      </button>
    </Sheet>
  );
}

function ReassignSheet({ asset, users, onClose }: { asset: Asset; users: UserOption[]; onClose: () => void }) {
  const done = useDone(onClose);
  const key = useIdempotencyKey();
  const post = usePost();
  const [toUserId, setToUserId] = useState("");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const missing = !toUserId || !reason.trim();
  return (
    <Sheet open onClose={onClose} label="เปลี่ยนผู้รับผิดชอบ">
      <h2>เปลี่ยนผู้รับผิดชอบ {asset.name}</h2>
      <p className="lead">
        มีผลทันทีโดยไม่ต้องรอตอบรับ ห้องคงเดิม (ห้อง {asset.roomCode}) บันทึกในประวัติว่าผู้ดูแลระบบเป็นผู้เปลี่ยน
      </p>
      <label className="field">
        <span>ผู้รับผิดชอบคนใหม่</span>
        <UserSelect users={users} value={toUserId} onChange={setToUserId} invalid={touched && !toUserId} exclude={asset.custodianId} />
      </label>
      <ReasonField value={reason} onChange={setReason} invalid={touched && !reason.trim()} placeholder="เช่น ผู้ดูแลเดิมย้ายหน่วยงาน" />
      {touched && missing ? <p className="field-error">เลือกผู้รับผิดชอบคนใหม่และระบุเหตุผล</p> : null}
      {post.error ? <p className="field-error" role="alert">{post.error.error}</p> : null}
      <button
        type="button"
        className="btn"
        disabled={post.pending}
        onClick={async () => {
          setTouched(true);
          if (missing) return;
          if (await post.run(`/api/admin/assets/${asset.id}/reassign`, { toUserId, reason, idempotencyKey: key })) done();
        }}
      >
        {post.pending ? "กำลังบันทึก…" : "ยืนยันเปลี่ยนผู้รับผิดชอบ"}
      </button>
      <button type="button" className="btn secondary" onClick={onClose}>
        ยกเลิก
      </button>
    </Sheet>
  );
}

function DisposeSheet({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const done = useDone(onClose);
  const post = usePost();
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  return (
    <Sheet open onClose={onClose} label="จำหน่ายออก">
      <h2>จำหน่าย {asset.name} ออก?</h2>
      <p className="lead">
        เลข {asset.code} จะไม่แสดงในรายการครุภัณฑ์ ของฉัน และการทบทวนอีก ย้ายหรือส่งต่อไม่ได้
        หน้ารายละเอียดและประวัติยังเปิดดูได้ ย้อนกลับจากหน้าเว็บไม่ได้
      </p>
      <ReasonField value={reason} onChange={setReason} invalid={touched && !reason.trim()} placeholder="เช่น ชำรุดซ่อมไม่คุ้ม จำหน่ายตามมติคณะกรรมการ" />
      {touched && !reason.trim() ? <p className="field-error">ระบุเหตุผลที่จำหน่าย</p> : null}
      {post.error ? <p className="field-error" role="alert">{post.error.error}</p> : null}
      <button
        type="button"
        className="btn"
        disabled={post.pending}
        onClick={async () => {
          setTouched(true);
          if (!reason.trim()) return;
          if (await post.run(`/api/admin/assets/${asset.id}/dispose`, { reason })) done();
        }}
      >
        {post.pending ? "กำลังบันทึก…" : "จำหน่ายออก"}
      </button>
      <button type="button" className="btn secondary" onClick={onClose}>
        ไม่จำหน่าย
      </button>
    </Sheet>
  );
}

function CancelSheet({ asset, toName, onClose }: { asset: Asset; toName: string; onClose: () => void }) {
  const done = useDone(onClose);
  const post = usePost();
  return (
    <Sheet open onClose={onClose} label="ยกเลิกคำขอส่งต่อ">
      <h2>ยกเลิกคำขอส่งต่อให้{toName}?</h2>
      <p className="lead">
        {asset.name} ยังอยู่กับ{asset.custodianName}ที่ห้อง {asset.roomCode} เหมือนเดิม บันทึกในประวัติว่าผู้ดูแลระบบยกเลิก
      </p>
      {post.error ? <p className="field-error" role="alert">{post.error.error}</p> : null}
      <button
        type="button"
        className="btn"
        disabled={post.pending}
        onClick={async () => {
          if (await post.run(`/api/admin/assets/${asset.id}/cancel-transfer`)) done();
        }}
      >
        ยกเลิกคำขอ
      </button>
      <button type="button" className="btn secondary" onClick={onClose}>
        ไม่ยกเลิก
      </button>
    </Sheet>
  );
}
