"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { usePost } from "@/components/client";
import { Icon } from "@/components/Icon";

type Values = { code: string; name: string; departmentId: number | null };

/** ฟอร์มเพิ่ม/แก้ไขห้อง (ตรวจเลขห้องซ้ำในสาขาเดียวกันที่ server) */
export function RoomForm({
  roomId,
  initial,
  departments,
  assetCount = 0,
}: {
  /** ไม่มี = เพิ่มห้องใหม่ */
  roomId?: number;
  initial?: Values;
  departments: { id: number; name: string }[];
  assetCount?: number;
}) {
  const router = useRouter();
  const creating = !roomId;
  const [v, setV] = useState<Values>(
    initial ?? { code: "", name: "", departmentId: departments.length === 1 ? departments[0].id : null },
  );
  const [touched, setTouched] = useState(false);
  const [saved, setSaved] = useState(false);
  const post = usePost<{ id: number; changed?: boolean }>();

  const set = <K extends keyof Values>(k: K, val: Values[K]) => {
    setSaved(false);
    setV((p) => ({ ...p, [k]: val }));
  };
  const missing = !v.code.trim() || !v.departmentId;
  const deptChanged = !!initial && initial.departmentId !== v.departmentId;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (missing) return;
    const r = await post.run(creating ? "/api/admin/rooms" : `/api/admin/rooms/${roomId}`, v);
    if (!r) return;
    if (creating) {
      router.push(`/admin/rooms/${r.id}?created=1`);
    } else {
      setSaved(true);
      router.refresh();
    }
  }

  const fields = (
    <div className="stack" style={{ gap: 14 }}>
      <label className="field">
        <span>เลขห้อง</span>
        <input
          className="input"
          value={v.code}
          onChange={(e) => set("code", e.target.value)}
          autoComplete="off"
          placeholder="เช่น 304"
          aria-invalid={touched && !v.code.trim()}
        />
      </label>
      <label className="field">
        <span>ชื่อห้อง (ไม่บังคับ)</span>
        <input
          className="input"
          value={v.name}
          onChange={(e) => set("name", e.target.value)}
          autoComplete="off"
          placeholder="เช่น ห้องปฏิบัติการคอมพิวเตอร์"
        />
      </label>
      <label className="field">
        <span>สาขา</span>
        <select
          className="input"
          value={v.departmentId ?? ""}
          onChange={(e) => set("departmentId", e.target.value ? Number(e.target.value) : null)}
          aria-invalid={touched && !v.departmentId}
        >
          <option value="" disabled>
            เลือกสาขา
          </option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      {deptChanged && assetCount > 0 ? (
        <p className="note" style={{ margin: "0 4px", fontSize: 14 }}>
          <Icon name="info" size={18} />
          <span>
            ห้องนี้มีครุภัณฑ์ {assetCount} รายการ เปลี่ยนสาขาแล้วบุคลากรของสาขาใหม่จะเห็นครุภัณฑ์ในห้องนี้แทนสาขาเดิม
          </span>
        </p>
      ) : null}
      {touched && missing ? <p className="field-error">กรอกเลขห้องและเลือกสาขา</p> : null}
      {post.error ? (
        <p className="field-error" role="alert">
          {post.error.error}
        </p>
      ) : null}
      {saved ? (
        <p className="tone-ok saved-msg" role="status">
          <Icon name="check" size={18} stroke={2.4} /> บันทึกแล้ว
        </p>
      ) : null}
    </div>
  );

  if (creating) {
    return (
      <form onSubmit={submit} noValidate style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ flex: 1, padding: "16px 16px 0" }}>{fields}</div>
        <div className="actionbar">
          <button type="submit" className="btn" disabled={post.pending}>
            {post.pending ? "กำลังเพิ่ม…" : "เพิ่มห้อง"}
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
