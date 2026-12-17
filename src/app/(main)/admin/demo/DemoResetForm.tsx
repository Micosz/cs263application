"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { usePost } from "@/components/client";

/** พิมพ์ "รีเซ็ต" แล้วกดปุ่ม เพื่อกันกดพลาด */
export function DemoResetForm() {
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState<{ assets: number; rooms: number } | null>(null);
  const post = usePost<{ assets: number; rooms: number; users: number }>();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await post.run("/api/admin/demo-reset", { confirm });
    if (r) {
      setDone(r);
      setConfirm("");
      router.refresh();
    }
  }

  return (
    <form onSubmit={submit} className="stack" style={{ marginTop: 18, gap: 12 }}>
      <label className="field">
        <span>พิมพ์คำว่า รีเซ็ต เพื่อยืนยัน</span>
        <input className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="รีเซ็ต" />
      </label>
      {post.error ? <p className="field-error" role="alert">{post.error.error}</p> : null}
      {done ? (
        <p className="note" role="status">รีเซ็ตแล้ว: ครุภัณฑ์ {done.assets} ชิ้น ใน {done.rooms} ห้อง</p>
      ) : null}
      <button type="submit" className="btn" disabled={post.pending || confirm.trim() !== "รีเซ็ต"}>
        {post.pending ? "กำลังรีเซ็ต…" : "รีเซ็ตข้อมูลเดโม"}
      </button>
    </form>
  );
}
