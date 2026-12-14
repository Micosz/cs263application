"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Thumb } from "@/components/bits";
import { Sheet, usePost } from "@/components/client";
import { Icon } from "@/components/Icon";

type TypeRow = {
  key: string;
  label: string;
  sort: number;
  assetCount: number;
  activeCount: number;
  hasImage: boolean;
};

/** รายการประเภท กดเพื่อแก้ชื่อ/ลำดับ หรือลบ (เฉพาะประเภทที่ไม่มีครุภัณฑ์ใช้) */
export function AssetTypeList({ types }: { types: TypeRow[] }) {
  const [editing, setEditing] = useState<TypeRow | null>(null);
  const close = useCallback(() => setEditing(null), []);
  return (
    <>
      <div className="list">
        {types.map((t) => (
          <button key={t.key} type="button" className="item type-row" onClick={() => setEditing(t)}>
            <Thumb type={t.key} size={48} />
            <span className="item-body">
              <span className="item-title">{t.label}</span>
              <span className="mono">{t.key}</span>
              <span className="meta">
                ครุภัณฑ์ {t.activeCount} รายการ
                {t.assetCount > t.activeCount ? ` (จำหน่ายแล้ว ${t.assetCount - t.activeCount})` : ""}, ลำดับ {t.sort}
                {t.hasImage ? "" : ", ใช้รูปทั่วไป"}
              </span>
            </span>
            <span className="meta" style={{ fontWeight: 600, color: "var(--ink)" }}>แก้ไข</span>
          </button>
        ))}
        {!types.length ? <p className="empty">ยังไม่มีประเภทครุภัณฑ์</p> : null}
      </div>
      {editing ? <EditSheet key={editing.key} type={editing} onClose={close} /> : null}
    </>
  );
}

function EditSheet({ type, onClose }: { type: TypeRow; onClose: () => void }) {
  const router = useRouter();
  const [label, setLabel] = useState(type.label);
  const [sort, setSort] = useState(String(type.sort));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const save = usePost();
  const del = usePost();
  const sortNum = Number(sort);
  const invalid = !label.trim() || sort.trim() === "" || !Number.isInteger(sortNum);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (invalid) return;
    if (await save.run(`/api/admin/asset-types/${encodeURIComponent(type.key)}`, { label, sort: sortNum })) {
      onClose();
      router.refresh();
    }
  }

  return (
    <Sheet open onClose={onClose} label={`แก้ไขประเภท ${type.label}`}>
      <h2>แก้ไขประเภท</h2>
      <p className="lead">
        รหัส <span className="mono" style={{ fontSize: 14, color: "var(--ink)" }}>{type.key}</span> แก้ไขไม่ได้
        เพราะครุภัณฑ์และรูปประกอบอ้างถึงรหัสนี้
      </p>
      <form onSubmit={submit} noValidate className="stack" style={{ gap: 12 }}>
        <label className="field">
          <span>ชื่อประเภท</span>
          <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} aria-invalid={!label.trim()} />
        </label>
        <label className="field">
          <span>ลำดับการแสดง (น้อยแสดงก่อน)</span>
          <input
            className="input"
            inputMode="numeric"
            value={sort}
            onChange={(e) => setSort(e.target.value.replace(/[^\d]/g, ""))}
            aria-invalid={sort.trim() === ""}
          />
        </label>
        {save.error ? <p className="field-error" role="alert">{save.error.error}</p> : null}
        <button type="submit" className="btn" disabled={save.pending || invalid} style={{ flex: "none" }}>
          {save.pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </form>
      {type.assetCount === 0 ? (
        confirmDelete ? (
          <div className="alert warn" role="note" style={{ margin: "4px 0 0", flexDirection: "column", gap: 8 }}>
            <span>
              <strong>ลบประเภท {type.label}?</strong>ลบแล้วเลือกประเภทนี้ไม่ได้อีก (ยังไม่มีครุภัณฑ์ใช้ประเภทนี้)
            </span>
            {del.error ? <p className="field-error" role="alert">{del.error.error}</p> : null}
            <span style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                className="btn sm"
                disabled={del.pending}
                onClick={async () => {
                  if (await del.run(`/api/admin/asset-types/${encodeURIComponent(type.key)}/delete`)) {
                    onClose();
                    router.refresh();
                  }
                }}
              >
                ลบประเภท
              </button>
              <button type="button" className="btn secondary sm" onClick={() => setConfirmDelete(false)}>
                ไม่ลบ
              </button>
            </span>
          </div>
        ) : (
          <button type="button" className="btn secondary sm danger-text" style={{ flex: "none" }} onClick={() => setConfirmDelete(true)}>
            ลบประเภทนี้
          </button>
        )
      ) : (
        <p className="note" style={{ margin: "0 4px", fontSize: 14 }}>
          <Icon name="info" size={18} />
          <span>มีครุภัณฑ์ใช้ประเภทนี้ {type.assetCount} รายการ จึงลบไม่ได้</span>
        </p>
      )}
      <button type="button" className="btn secondary" onClick={onClose} style={{ flex: "none" }}>
        ปิด
      </button>
    </Sheet>
  );
}

/** เพิ่มประเภทใหม่: ตั้งรหัสครั้งเดียว (a-z 0-9 -) */
export function NewAssetTypeForm({ nextSort }: { nextSort: number }) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [label, setLabel] = useState("");
  const [sort, setSort] = useState(String(nextSort));
  const [touched, setTouched] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const post = usePost<{ key: string }>();
  const keyOk = /^[a-z0-9-]+$/.test(key.trim().toLowerCase());
  const missing = !keyOk || !label.trim() || sort.trim() === "";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    setAdded(null);
    if (missing) return;
    const r = await post.run("/api/admin/asset-types", { key, label, sort: Number(sort) });
    if (!r) return;
    setAdded(label.trim());
    setKey("");
    setLabel("");
    setSort(String(Number(sort) + 1));
    setTouched(false);
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate className="card pad16 stack" style={{ gap: 14 }}>
      <label className="field">
        <span>รหัสประเภท (ภาษาอังกฤษ ตั้งแล้วแก้ไม่ได้)</span>
        <input
          className="input"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          placeholder="เช่น air-con"
          aria-invalid={touched && !keyOk}
        />
      </label>
      <label className="field">
        <span>ชื่อประเภท</span>
        <input
          className="input"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          autoComplete="off"
          placeholder="เช่น เครื่องปรับอากาศ"
          aria-invalid={touched && !label.trim()}
        />
      </label>
      <label className="field">
        <span>ลำดับการแสดง</span>
        <input
          className="input"
          inputMode="numeric"
          value={sort}
          onChange={(e) => setSort(e.target.value.replace(/[^\d]/g, ""))}
          aria-invalid={touched && sort.trim() === ""}
        />
      </label>
      <p className="note" style={{ margin: "0 4px", fontSize: 14 }}>
        <Icon name="info" size={18} />
        <span>ประเภทใหม่ใช้รูปกล่องทั่วไปทั้งบนเว็บและในข้อความ LINE จนกว่าจะเพิ่มรูปของประเภทนั้น</span>
      </p>
      {touched && missing ? (
        <p className="field-error">กรอกรหัส (a-z, 0-9 และขีด) ชื่อประเภท และลำดับ</p>
      ) : null}
      {post.error ? <p className="field-error" role="alert">{post.error.error}</p> : null}
      {added ? (
        <p className="tone-ok saved-msg" role="status">
          <Icon name="check" size={18} stroke={2.4} /> เพิ่มประเภท {added} แล้ว
        </p>
      ) : null}
      <button type="submit" className="btn block" disabled={post.pending}>
        {post.pending ? "กำลังเพิ่ม…" : "เพิ่มประเภท"}
      </button>
    </form>
  );
}
