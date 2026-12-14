"use client";

import { Avatar } from "@/components/bits";
import { usePost } from "@/components/client";

type U = { username: string; fullName: string; position: string; avatarBg: string; avatarFg: string; tag?: string };

/** สลับผู้ใช้ตัวอย่าง แสดงและทำงานเฉพาะ development */
export function DevLogin({ users, next }: { users: U[]; next: string }) {
  const post = usePost();
  return (
    <section className="dev-box" aria-labelledby="dev-title">
      <h2 id="dev-title">ผู้ใช้ตัวอย่าง (เฉพาะ development)</h2>
      <p className="meta">
        ใช้ทดลองขั้นตอนส่งต่อในเครื่องโดยไม่ต้องมี LINE ปุ่มนี้ไม่มีใน production build
      </p>
      <div className="list">
        {users.map((u) => (
          <button
            key={u.username}
            type="button"
            className="pick-row"
            disabled={post.pending}
            onClick={async () => {
              if (await post.run("/api/dev/login", { username: u.username })) window.location.href = next;
            }}
          >
            <Avatar person={u} size={40} />
            <span className="kv-main">
              <b>
                {u.fullName}
                {u.tag ? ` (${u.tag})` : null}
              </b>
              <span className="meta">
                {u.username}, {u.position}
              </span>
            </span>
          </button>
        ))}
      </div>
      {post.error ? <p className="field-error" style={{ marginTop: 8 }}>{post.error.error}</p> : null}
    </section>
  );
}
