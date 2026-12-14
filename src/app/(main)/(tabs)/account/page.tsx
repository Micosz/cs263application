import Link from "next/link";
import { Avatar, PageHead } from "@/components/bits";
import { Icon } from "@/components/Icon";
import { requireUser } from "@/lib/auth";
import { isLineLoginConfigured } from "@/lib/line/config";
import { isAdmin } from "@/services/permissions";
import { listMyAssets } from "@/services/queries";
import { LineManage, LogoutButton, Prefs } from "./AccountClient";

export const metadata = { title: "บัญชี" };

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ linked?: string; error?: string }>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const { rows } = await listMyAssets(user);

  return (
    <div className="content narrow">
      <PageHead title="บัญชี" />
      {sp.linked ? (
        <div className="alert ok" role="status" style={{ margin: "0 var(--gutter) 14px" }}>
          <Icon name="check" size={19} color="var(--green)" />
          <span><strong>เชื่อมบัญชีแล้ว</strong>จะเริ่มแจ้งเตือนทาง LINE ตั้งแต่ตอนนี้</span>
        </div>
      ) : null}
      {sp.error === "line_taken" ? (
        <div className="alert err" role="alert" style={{ margin: "0 var(--gutter) 14px" }}>
          <Icon name="warning" size={19} color="var(--red)" />
          <span><strong>เชื่อม LINE ไม่สำเร็จ</strong>บัญชี LINE นี้เชื่อมกับผู้ใช้อื่นอยู่แล้ว ติดต่อผู้ดูแลระบบ</span>
        </div>
      ) : null}
      <div className="pad">
        <div className="card identity">
          <Avatar person={user} size={56} />
          <div>
            <b>{user.fullName}</b>
            <span className="meta">{user.position}</span>
            <span className="mono">{user.username}</span>
          </div>
        </div>

        <div className="card" style={{ marginTop: 12 }}>
          <Link href="/mine" className="kv">
            <span className="k-icon"><Icon name="box" /></span>
            <span className="kv-main">ครุภัณฑ์ที่ฉันดูแล</span>
            <span className="meta">{rows.length} รายการ</span>
            <Icon name="chevronRight" size={18} color="var(--muted)" />
          </Link>
          {isAdmin(user) ? (
            <Link href="/admin" className="kv">
              <span className="k-icon"><Icon name="wrench" /></span>
              <span className="kv-main">
                <span>ผู้ดูแลระบบ</span>
                <span className="sub muted">จัดการผู้ใช้ ออกรหัสเชื่อม LINE และดูบันทึกการทำงาน</span>
              </span>
              <Icon name="chevronRight" size={18} color="var(--muted)" />
            </Link>
          ) : null}
          <Link href="/account/history" className="kv">
            <span className="k-icon"><Icon name="clock" /></span>
            <span className="kv-main">
              <span>ประวัติของฉัน</span>
              <span className="sub muted">ทบทวน ส่งต่อ รับ และย้ายห้องที่ฉันทำ</span>
            </span>
            <Icon name="chevronRight" size={18} color="var(--muted)" />
          </Link>
          <div className="kv">
            <span className="k-icon"><Icon name="chat" /></span>
            <span className="kv-main">
              <span>LINE</span>
              {user.lineUserId ? (
                <span className="sub tone-ok">เชื่อมกับ {user.lineDisplayName ?? "LINE"} แล้ว</span>
              ) : (
                <span className="sub tone-warn">ยังไม่เชื่อม LINE จะไม่ได้รับแจ้งเตือน</span>
              )}
            </span>
            {user.lineUserId ? (
              <LineManage lineName={user.lineDisplayName ?? "LINE"} />
            ) : isLineLoginConfigured() ? (
              <a href="/api/auth/line/login?next=%2Faccount" className="btn line sm" style={{ flex: "none" }}>เชื่อม LINE</a>
            ) : (
              <span className="meta" style={{ maxWidth: 140, textAlign: "right" }}>ยังไม่ได้ตั้งค่า LINE Login</span>
            )}
          </div>
        </div>

        <h2 className="section-title">แจ้งเตือนทาง LINE เมื่อ</h2>
        <Prefs notifyReview={user.notifyReview} notifyResult={user.notifyResult} />

        <div className="card" style={{ marginTop: 12 }}>
          <div className="kv">
            <span className="k-icon"><Icon name="help" /></span>
            <span className="kv-main">
              <span>ติดต่อผู้ดูแลระบบ</span>
              <span className="sub muted">งานไอที ห้อง 213</span>
            </span>
          </div>
          <LogoutButton />
        </div>
      </div>
    </div>
  );
}
