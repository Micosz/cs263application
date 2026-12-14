"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { usePost } from "@/components/client";
import { Icon } from "@/components/Icon";

export type RoomOption = { id: number; code: string; name: string; departmentName: string };
export type UserOption = { id: string; fullName: string; username: string; departmentName: string };
export type TypeOption = { key: string; label: string };

/** จัดกลุ่มตัวเลือกตามสาขา (คงลำดับเดิม) */
export function byDepartment<T extends { departmentName: string }>(items: T[]) {
  const groups = new Map<string, T[]>();
  for (const it of items) groups.set(it.departmentName, [...(groups.get(it.departmentName) ?? []), it]);
  return [...groups.entries()];
}

export function RoomSelect({
  rooms,
  value,
  onChange,
  invalid,
  exclude,
}: {
  rooms: RoomOption[];
  value: number | null;
  onChange: (v: number | null) => void;
  invalid?: boolean;
  exclude?: number;
}) {
  return (
    <select
      className="input"
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      aria-invalid={invalid}
    >
      <option value="" disabled>
        เลือกห้อง
      </option>
      {byDepartment(rooms).map(([dept, items]) => (
        <optgroup key={dept} label={dept}>
          {items.map((r) => (
            <option key={r.id} value={r.id} disabled={r.id === exclude}>
              {r.code}
              {r.name ? ` ${r.name}` : ""}
              {r.id === exclude ? " (ห้องปัจจุบัน)" : ""}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

export function UserSelect({
  users,
  value,
  onChange,
  invalid,
  exclude,
}: {
  users: UserOption[];
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  exclude?: string;
}) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid}>
      <option value="" disabled>
        เลือกผู้รับผิดชอบ
      </option>
      {byDepartment(users).map(([dept, items]) => (
        <optgroup key={dept} label={dept}>
          {items.map((u) => (
            <option key={u.id} value={u.id} disabled={u.id === exclude}>
              {u.fullName} ({u.username}){u.id === exclude ? " ผู้ดูแลปัจจุบัน" : ""}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

type Values = { code: string; name: string; typeKey: string; roomId: number | null; custodianId: string };

/**
 * ฟอร์มเพิ่มครุภัณฑ์ (ทุกช่อง) / แก้ไขข้อมูลทั่วไป (เลข ชื่อ ประเภท)
 * ห้องและผู้รับผิดชอบของชิ้นที่มีอยู่แล้วเปลี่ยนผ่านปุ่ม "ย้ายห้อง" / "เปลี่ยนผู้รับผิดชอบ" เพื่อให้มีประวัติ
 */
export function AssetForm({
  assetId,
  initial,
  types,
  rooms = [],
  users = [],
  disabled = false,
}: {
  /** ไม่มี = เพิ่มครุภัณฑ์ใหม่ */
  assetId?: string;
  initial?: Pick<Values, "code" | "name" | "typeKey">;
  types: TypeOption[];
  rooms?: RoomOption[];
  users?: UserOption[];
  disabled?: boolean;
}) {
  const router = useRouter();
  const creating = !assetId;
  const [v, setV] = useState<Values>({
    code: initial?.code ?? "",
    name: initial?.name ?? "",
    typeKey: initial?.typeKey ?? "",
    roomId: null,
    custodianId: "",
  });
  const [touched, setTouched] = useState(false);
  const [saved, setSaved] = useState(false);
  const post = usePost<{ id: string; changed?: boolean }>();

  const set = <K extends keyof Values>(k: K, val: Values[K]) => {
    setSaved(false);
    setV((p) => ({ ...p, [k]: val }));
  };
  const missing = !v.code.trim() || !v.name.trim() || !v.typeKey || (creating && (!v.roomId || !v.custodianId));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (missing || disabled) return;
    const body = creating ? v : { code: v.code, name: v.name, typeKey: v.typeKey };
    const r = await post.run(creating ? "/api/admin/assets" : `/api/admin/assets/${assetId}`, body);
    if (!r) return;
    if (creating) {
      router.push(`/admin/assets/${r.id}?created=1`);
    } else {
      setSaved(true);
      router.refresh();
    }
  }

  const fields = (
    <div className="stack" style={{ gap: 14 }}>
      <label className="field">
        <span>เลขครุภัณฑ์</span>
        <input
          className="input mono-input"
          value={v.code}
          onChange={(e) => set("code", e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          placeholder="เช่น 7440-001-0012/66"
          disabled={disabled}
          aria-invalid={touched && !v.code.trim()}
        />
      </label>
      <label className="field">
        <span>ชื่อครุภัณฑ์</span>
        <input
          className="input"
          value={v.name}
          onChange={(e) => set("name", e.target.value)}
          autoComplete="off"
          placeholder="เช่น โน้ตบุ๊ก Dell Latitude 5440"
          disabled={disabled}
          aria-invalid={touched && !v.name.trim()}
        />
      </label>
      <label className="field">
        <span>ประเภท</span>
        <select
          className="input"
          value={v.typeKey}
          onChange={(e) => set("typeKey", e.target.value)}
          disabled={disabled}
          aria-invalid={touched && !v.typeKey}
        >
          <option value="" disabled>
            เลือกประเภท
          </option>
          {types.map((t) => (
            <option key={t.key} value={t.key}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      {creating ? (
        <>
          <label className="field">
            <span>ห้อง</span>
            <RoomSelect rooms={rooms} value={v.roomId} onChange={(x) => set("roomId", x)} invalid={touched && !v.roomId} />
          </label>
          <label className="field">
            <span>ผู้รับผิดชอบ</span>
            <UserSelect
              users={users}
              value={v.custodianId}
              onChange={(x) => set("custodianId", x)}
              invalid={touched && !v.custodianId}
            />
          </label>
        </>
      ) : null}
      {touched && missing ? (
        <p className="field-error">
          {creating ? "กรอกเลขครุภัณฑ์ ชื่อ และเลือกประเภท ห้อง ผู้รับผิดชอบ" : "กรอกเลขครุภัณฑ์ ชื่อ และเลือกประเภท"}
        </p>
      ) : null}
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
        <div style={{ flex: 1, padding: "16px 16px 0" }}>
          {fields}
          <p className="note" style={{ margin: "16px 4px 0", fontSize: 14 }}>
            <Icon name="info" size={18} />
            <span>เลือกได้เฉพาะห้องและผู้ใช้ที่ใช้งานอยู่ ประวัติของครุภัณฑ์จะเริ่มจากรายการ “เพิ่มเข้าระบบ”</span>
          </p>
        </div>
        <div className="actionbar">
          <button type="submit" className="btn" disabled={post.pending}>
            {post.pending ? "กำลังเพิ่ม…" : "เพิ่มครุภัณฑ์"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="card pad16">
      {fields}
      {!disabled ? (
        <button type="submit" className="btn block" style={{ marginTop: 16 }} disabled={post.pending}>
          {post.pending ? "กำลังบันทึก…" : "บันทึกการแก้ไข"}
        </button>
      ) : null}
    </form>
  );
}
