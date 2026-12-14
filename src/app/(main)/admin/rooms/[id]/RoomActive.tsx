"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Sheet, usePost } from "@/components/client";
import { Icon } from "@/components/Icon";

/** ปิดการใช้งานห้อง (แทนการลบ) / เปิดการใช้งานอีกครั้ง */
export function RoomActive({
  room,
  active,
  assetCount,
  pendingInCount,
}: {
  room: { id: number; code: string };
  active: boolean;
  assetCount: number;
  pendingInCount: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const post = usePost();

  async function apply(next: boolean) {
    if (await post.run(`/api/admin/rooms/${room.id}/active`, { active: next })) {
      setOpen(false);
      router.refresh();
    }
  }

  if (!active) {
    return (
      <div style={{ padding: "0 16px 16px" }}>
        {post.error ? <p className="field-error" role="alert" style={{ marginBottom: 8 }}>{post.error.error}</p> : null}
        <button type="button" className="btn secondary sm block" disabled={post.pending} onClick={() => apply(true)}>
          เปิดการใช้งานอีกครั้ง
        </button>
      </div>
    );
  }

  const blocked = assetCount > 0 || pendingInCount > 0;
  return (
    <>
      <div style={{ padding: "0 16px 16px" }}>
        {blocked ? (
          <p className="note" style={{ marginBottom: 10, fontSize: 14 }}>
            <Icon name="info" size={18} />
            <span>
              {assetCount > 0
                ? `ยังมีครุภัณฑ์ ${assetCount} รายการในห้องนี้ ย้ายออกหรือจำหน่ายออกก่อนจึงปิดการใช้งานได้`
                : `มีคำขอส่งต่อ ${pendingInCount} รายการที่รอย้ายเข้าห้องนี้ รอให้ตอบหรือยกเลิกก่อนจึงปิดการใช้งานได้`}
            </span>
          </p>
        ) : null}
        <button
          type="button"
          className="btn secondary sm block danger-text"
          disabled={blocked}
          onClick={() => setOpen(true)}
        >
          ปิดการใช้งานห้อง
        </button>
      </div>
      <Sheet open={open} onClose={close} label="ปิดการใช้งานห้อง">
        <h2>ปิดการใช้งานห้อง {room.code}?</h2>
        <p className="lead">
          ห้องนี้จะเลือกเป็นห้องปลายทางตอนย้ายหรือส่งต่อไม่ได้ ประวัติที่อ้างถึงห้องนี้ยังอยู่ครบ เปิดการใช้งานกลับได้ภายหลัง
        </p>
        {post.error ? <p className="field-error" role="alert">{post.error.error}</p> : null}
        <button type="button" className="btn" disabled={post.pending} onClick={() => apply(false)}>
          ปิดการใช้งาน
        </button>
        <button type="button" className="btn secondary" onClick={close}>
          ไม่ปิด
        </button>
      </Sheet>
    </>
  );
}
