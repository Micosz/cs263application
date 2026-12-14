"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { usePost } from "@/components/client";
import { Icon } from "@/components/Icon";

type Role = "staff" | "admin";
type Values = { username: string; fullName: string; position: string; departmentId: number | null; role: Role };

const ROLE_OPTIONS: [Role, string][] = [
  ["staff", "บุคลากร"],
  ["admin", "ผู้ดูแลระบบ"],
];

/** ฟอร์มเพิ่ม/แก้ไขผู้ใช้ (ตรวจข้อมูลซ้ำที่ server เสมอ) */
export function UserForm({
  userId,
  initial,
  departments,
  isSelf = false,
}: {
  /** ไม่มี = เพิ่มผู้ใช้ใหม่ */
  userId?: string;
  initial?: Values;
  departments: { id: number; name: string }[];
  isSelf?: boolean;
}) {
  const router = useRouter();
  const creating = !userId;
  const [v, setV] = useState<Values>(
    initial ?? {
      username: "",
      fullName: "",
      position: "",
      departmentId: departments.length === 1 ? departments[0].id : null,
      role: "staff",
    },
  );
  const [touched, setTouched] = useState(false);
  const [saved, setSaved] = useState(false);
  const post = usePost<{ id: string; changed?: boolean }>();

  const set = <K extends keyof Values>(k: K, val: Values[K]) => {
    setSaved(false);
    setV((p) => ({ ...p, [k]: val }));
  };
  const missing = !v.username.trim() || !v.fullName.trim() || !v.departmentId;
  const roleChanged = !!initial && initial.role !== v.role;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (missing) return;
    const r = await post.run(creating ? "/api/admin/users" : `/api/admin/users/${userId}`, v);
    if (!r) return;
    if (creating) {
      router.push(`/admin/users/${r.id}?created=1`);
    } else {
      setSaved(true);
      router.refresh();
    }
  }

  const fields = (
    <div className="stack" style={{ gap: 14 }}>
      <label className="field">
        <span>ชื่อผู้ใช้ TU</span>
        <input
          className="input"
          value={v.username}
          onChange={(e) => set("username", e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          placeholder="เช่น aree.s"
          aria-invalid={touched && !v.username.trim()}
        />
      </label>
      <label className="field">
        <span>ชื่อ-นามสกุล</span>
        <input
          className="input"
          value={v.fullName}
          onChange={(e) => set("fullName", e.target.value)}
          autoComplete="off"
          placeholder="เช่น คุณอารีย์ สุขใจ"
          aria-invalid={touched && !v.fullName.trim()}
        />
      </label>
      <label className="field">
        <span>ตำแหน่ง</span>
        <input
          className="input"
          value={v.position}
          onChange={(e) => set("position", e.target.value)}
          autoComplete="off"
          placeholder="เช่น นักวิชาการคอมพิวเตอร์"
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
      <div className="field" role="radiogroup" aria-label="บทบาท">
        <span>บทบาท</span>
        <div className="seg tall">
          {ROLE_OPTIONS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={v.role === id}
              disabled={isSelf}
              onClick={() => set("role", id)}
            >
              {label}
            </button>
          ))}
        </div>
        {isSelf ? (
          <p className="note" style={{ margin: "2px 4px 0", fontSize: 14 }}>
            <Icon name="info" size={18} />
            <span>เปลี่ยนบทบาทของตัวเองไม่ได้ ให้ผู้ดูแลระบบคนอื่นเปลี่ยนให้</span>
          </p>
        ) : roleChanged ? (
          <p className="note" style={{ margin: "2px 4px 0", fontSize: 14 }}>
            <Icon name="info" size={18} />
            <span>
              {v.role === "admin"
                ? "บันทึกแล้วผู้ใช้นี้จะเข้าหน้าผู้ดูแลระบบและเห็นครุภัณฑ์ทุกสาขาได้"
                : "บันทึกแล้วผู้ใช้นี้จะเข้าหน้าผู้ดูแลระบบไม่ได้อีก"}
            </span>
          </p>
        ) : null}
      </div>
      {touched && missing ? <p className="field-error">กรอกชื่อผู้ใช้ TU ชื่อ-นามสกุล และเลือกสาขา</p> : null}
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
          <p className="note" style={{ margin: "16px 4px 0", fontSize: 14 }}>
            <Icon name="info" size={18} />
            <span>เพิ่มแล้วออกรหัสเชื่อมบัญชีให้เจ้าของบัญชี เพื่อเข้าสู่ระบบด้วย LINE ครั้งแรก</span>
          </p>
        </div>
        <div className="actionbar">
          <button type="submit" className="btn" disabled={post.pending}>
            {post.pending ? "กำลังเพิ่ม…" : "เพิ่มผู้ใช้"}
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
