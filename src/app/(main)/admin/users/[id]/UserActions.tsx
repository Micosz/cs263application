"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Sheet, usePost } from "@/components/client";
import { Icon } from "@/components/Icon";
import { fmtDateTime } from "@/lib/format";

type Target = { id: string; fullName: string; username: string };

/** ออกรหัสเชื่อมบัญชี (แสดงรหัสครั้งเดียว) และยกเลิกการเชื่อม LINE ของผู้ใช้ */
export function LineActions({
  user,
  hasLine,
  lineDisplayName,
  codePending,
  active,
  isSelf,
}: {
  user: Target;
  hasLine: boolean;
  lineDisplayName: string | null;
  codePending: boolean;
  active: boolean;
  isSelf: boolean;
}) {
  const router = useRouter();
  const [issueOpen, setIssueOpen] = useState(false);
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const [issued, setIssued] = useState<{ code: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState<"" | "code" | "msg">("");
  const issue = usePost<{ code: string; expiresAt: string }>();
  const unlink = usePost();
  const resetIssueError = issue.setError;

  const closeIssue = useCallback(() => {
    // รหัสอยู่ในหน้านี้ครั้งเดียว ปิดแล้วล้างทิ้ง
    setIssueOpen(false);
    setIssued(null);
    setCopied("");
    resetIssueError(null);
    router.refresh();
  }, [router, resetIssueError]);
  const closeUnlink = useCallback(() => setUnlinkOpen(false), []);

  async function copy(kind: "code" | "msg") {
    if (!issued) return;
    const text =
      kind === "code"
        ? issued.code
        : `รหัสเชื่อมบัญชีระบบติดตามครุภัณฑ์ของ ${user.fullName}\n` +
          `1. เปิด ${window.location.origin}/login แล้วเข้าสู่ระบบด้วย LINE\n` +
          `2. กรอกชื่อผู้ใช้ TU: ${user.username}\n` +
          `3. กรอกรหัส: ${issued.code}\n` +
          `ใช้ได้ครั้งเดียว ภายใน ${fmtDateTime(new Date(issued.expiresAt))}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
    } catch {
      setCopied("");
    }
  }

  return (
    <>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", padding: "0 16px 16px" }}>
        <button
          type="button"
          className="btn secondary sm"
          disabled={!active}
          onClick={() => setIssueOpen(true)}
        >
          <Icon name="chat" size={18} /> ออกรหัสเชื่อมบัญชี
        </button>
        {hasLine && !isSelf ? (
          <button type="button" className="btn secondary sm danger-text" onClick={() => setUnlinkOpen(true)}>
            ยกเลิกการเชื่อม LINE
          </button>
        ) : null}
      </div>
      {!active ? (
        <p className="note" style={{ margin: "-6px 16px 16px", fontSize: 14 }}>
          <Icon name="info" size={18} />
          <span>ผู้ใช้นี้ปิดการใช้งานอยู่ เปิดการใช้งานก่อนจึงออกรหัสได้</span>
        </p>
      ) : null}

      <Sheet open={issueOpen} onClose={closeIssue} label="ออกรหัสเชื่อมบัญชี">
        {issued ? (
          <>
            <h2>รหัสเชื่อมบัญชีของ {user.fullName}</h2>
            <p className="lead">
              ส่งรหัสนี้ให้เจ้าของบัญชีทางช่องทางที่ปลอดภัย ให้เขาเข้าสู่ระบบด้วย LINE แล้วกรอกชื่อผู้ใช้ TU{" "}
              <span className="mono" style={{ fontSize: 14, color: "var(--ink)" }}>{user.username}</span> และรหัสนี้
            </p>
            <output className="code-box" aria-label="รหัสเชื่อมบัญชี">{issued.code}</output>
            <p className="meta" style={{ margin: 0, textAlign: "center" }}>
              ใช้ได้ครั้งเดียว ภายใน {fmtDateTime(new Date(issued.expiresAt))}
            </p>
            <div className="alert warn" role="note" style={{ margin: "4px 0" }}>
              <Icon name="warning" size={19} color="var(--orange)" />
              <span>
                <strong>แสดงครั้งเดียว</strong>ปิดหน้าต่างนี้แล้วจะดูรหัสอีกไม่ได้ ถ้าลืมให้ออกรหัสใหม่ (รหัสเดิมจะใช้ไม่ได้ทันที)
              </span>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button type="button" className="btn secondary sm" onClick={() => copy("code")}>
                {copied === "code" ? "คัดลอกแล้ว" : "คัดลอกรหัส"}
              </button>
              <button type="button" className="btn secondary sm" onClick={() => copy("msg")}>
                {copied === "msg" ? "คัดลอกแล้ว" : "คัดลอกข้อความ"}
              </button>
            </div>
            <button type="button" className="btn" onClick={closeIssue}>
              เสร็จแล้ว
            </button>
          </>
        ) : (
          <>
            <h2>ออกรหัสเชื่อมบัญชีให้ {user.fullName}?</h2>
            <p className="lead">
              รหัสใช้ได้ครั้งเดียว อายุ 7 วัน และจะแสดงให้เห็นครั้งเดียวเท่านั้น
              {hasLine
                ? ` ตอนนี้ผู้ใช้นี้เชื่อมกับ LINE “${lineDisplayName ?? "LINE"}” อยู่ ถ้าใช้รหัสกับ LINE บัญชีอื่น บัญชีใหม่จะแทนที่บัญชีเดิม`
                : ""}
              {codePending ? " รหัสที่ออกไว้ก่อนหน้าจะใช้ไม่ได้ทันที" : ""}
            </p>
            {issue.error ? <p className="field-error" role="alert">{issue.error.error}</p> : null}
            <button
              type="button"
              className="btn"
              disabled={issue.pending}
              onClick={async () => {
                const r = await issue.run(`/api/admin/users/${user.id}/link-code`);
                if (r) setIssued(r);
              }}
            >
              {issue.pending ? "กำลังออกรหัส…" : "ออกรหัส"}
            </button>
            <button type="button" className="btn secondary" onClick={closeIssue}>
              ยกเลิก
            </button>
          </>
        )}
      </Sheet>

      <Sheet open={unlinkOpen} onClose={closeUnlink} label="ยกเลิกการเชื่อม LINE">
        <h2>ยกเลิกการเชื่อม LINE ของ {user.fullName}?</h2>
        <p className="lead">
          LINE “{lineDisplayName ?? "LINE"}” จะเข้าสู่ระบบเป็นผู้ใช้นี้และรับแจ้งเตือนไม่ได้อีก
          อุปกรณ์ที่ล็อกอินเป็นผู้ใช้นี้อยู่จะถูกออกจากระบบทันที
          จากนั้นออกรหัสใหม่ให้เจ้าของบัญชีตัวจริงเพื่อเชื่อม LINE ของเขาเอง
        </p>
        {unlink.error ? <p className="field-error" role="alert">{unlink.error.error}</p> : null}
        <button
          type="button"
          className="btn"
          disabled={unlink.pending}
          onClick={async () => {
            if (await unlink.run(`/api/admin/users/${user.id}/unlink-line`)) {
              setUnlinkOpen(false);
              router.refresh();
            }
          }}
        >
          ยกเลิกการเชื่อม
        </button>
        <button type="button" className="btn secondary" onClick={closeUnlink}>
          ไม่ยกเลิก
        </button>
      </Sheet>
    </>
  );
}

/** ปิดการใช้งาน (แทนการลบ) / เปิดการใช้งานอีกครั้ง */
export function ActiveToggle({
  user,
  active,
  isSelf,
  assetCount,
}: {
  user: Target;
  active: boolean;
  isSelf: boolean;
  assetCount: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const post = usePost();

  async function apply(next: boolean) {
    if (await post.run(`/api/admin/users/${user.id}/active`, { active: next })) {
      setOpen(false);
      router.refresh();
    }
  }

  if (isSelf) {
    return (
      <p className="note" style={{ padding: "0 16px 16px", fontSize: 14 }}>
        <Icon name="info" size={18} />
        <span>ปิดการใช้งานบัญชีของตัวเองไม่ได้</span>
      </p>
    );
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

  return (
    <>
      <div style={{ padding: "0 16px 16px" }}>
        <button type="button" className="btn secondary sm block danger-text" onClick={() => setOpen(true)}>
          ปิดการใช้งาน
        </button>
      </div>
      <Sheet open={open} onClose={close} label="ปิดการใช้งานผู้ใช้">
        <h2>ปิดการใช้งาน {user.fullName}?</h2>
        <p className="lead">
          ผู้ใช้นี้จะถูกออกจากระบบทุกอุปกรณ์ทันที เข้าสู่ระบบและรับแจ้งเตือนไม่ได้ ประวัติและข้อมูลยังอยู่ครบ
          เปิดการใช้งานกลับได้ภายหลัง
        </p>
        {assetCount > 0 ? (
          <div className="alert warn" role="note" style={{ margin: "0 0 4px" }}>
            <Icon name="warning" size={19} color="var(--orange)" />
            <span>
              <strong>ยังรับผิดชอบครุภัณฑ์ {assetCount} ชิ้น</strong>ควรให้ผู้ใช้นี้ส่งต่อให้คนอื่นก่อนปิดการใช้งาน
            </span>
          </div>
        ) : null}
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
