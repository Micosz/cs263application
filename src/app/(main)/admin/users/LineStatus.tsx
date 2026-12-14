import { Icon } from "@/components/Icon";
import type { AdminUserRow } from "@/services/admin";

/** สถานะ LINE ของผู้ใช้ในหน้าแอดมิน */
export function LineStatus({ user }: { user: Pick<AdminUserRow, "hasLine" | "lineDisplayName" | "codePending" | "active"> }) {
  if (user.hasLine) {
    return (
      <span className="status tone-ok user-line">
        <Icon name="check" size={16} stroke={2.4} />
        <span>
          เชื่อมแล้ว{user.lineDisplayName ? <span className="line-name"> ({user.lineDisplayName})</span> : null}
        </span>
      </span>
    );
  }
  if (user.codePending && user.active) {
    return <span className="status tone-info user-line">ออกรหัสแล้ว รอเชื่อม</span>;
  }
  return <span className={`status user-line ${user.active ? "tone-warn" : "muted"}`}>ยังไม่เชื่อม</span>;
}
