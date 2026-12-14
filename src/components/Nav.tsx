"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./Icon";

const TABS: { id: string; label: string; href: string; icon: IconName }[] = [
  { id: "home", label: "หน้าหลัก", href: "/", icon: "home" },
  { id: "all", label: "ค้นหา", href: "/assets", icon: "search" },
  { id: "mine", label: "ของฉัน", href: "/mine", icon: "box" },
  { id: "requests", label: "คำขอ", href: "/requests", icon: "swap" },
  { id: "account", label: "บัญชี", href: "/account", icon: "user" },
];

function activeTab(path: string) {
  if (path === "/") return "home";
  if (path.startsWith("/mine") || path.startsWith("/review")) return "mine";
  if (path.startsWith("/assets")) return "all";
  if (path.startsWith("/requests")) return "requests";
  if (path.startsWith("/account")) return "account";
  if (path.startsWith("/admin")) return "admin";
  return "";
}

/**
 * หัวเว็บทุกหน้า: บนคอมมีเมนูหลักและทางเข้าบัญชี
 * บนมือถือแสดงชื่อระบบเฉพาะหน้าหลัก หน้าอื่นเหลือแถบสี เพราะมีหัวหน้าของตัวเองและเมนูล่างแล้ว
 */
export function SiteHeader({ badge, name, isAdmin }: { badge: number; name: string; isAdmin: boolean }) {
  const active = activeTab(usePathname());
  const home = active === "home";
  const Title = home ? "h1" : "b";
  return (
    <header className={home ? "site-header is-home" : "site-header"}>
      <div className="site-head">
        <Link className="site-brand" href="/">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/tu-seal.png" alt="มหาวิทยาลัยธรรมศาสตร์" width={47} height={47} />
          <div>
            <Title>ครุภัณฑ์</Title>
            <span>วิทยาการคอมพิวเตอร์ มธ.</span>
          </div>
        </Link>
        <nav className="site-nav" aria-label="เมนูหลัก">
          {TABS.filter((t) => t.id !== "account").map((t) => (
            <Link key={t.id} href={t.href} aria-current={t.id === active ? "page" : undefined}>
              <Icon name={t.icon} size={19} stroke={1.8} />
              {t.label}
              {t.id === "requests" && badge > 0 ? <span aria-label={`รอคุณตอบ ${badge} รายการ`}>{badge}</span> : null}
            </Link>
          ))}
          {isAdmin ? (
            <Link href="/admin" aria-current={active === "admin" ? "page" : undefined}>
              <Icon name="wrench" size={19} />
              ผู้ดูแลระบบ
            </Link>
          ) : null}
        </nav>
        <Link className="site-profile" href="/account" aria-label={`บัญชีของ${name}`} aria-current={active === "account" ? "page" : undefined}>
          <Icon name="user" size={18} />
          {name}
        </Link>
      </div>
    </header>
  );
}

/** เมนูล่างบนมือถือ */
export function BottomNav({ badge }: { badge: number }) {
  const active = activeTab(usePathname());
  return (
    <nav className="bottom-nav" aria-label="เมนูหลัก">
      {TABS.map((t) => (
        <Link key={t.id} href={t.href} aria-current={t.id === active ? "page" : undefined}>
          <span className="nav-icon">
            <Icon name={t.icon} size={24} stroke={1.9} />
            {t.id === "requests" && badge > 0 ? (
              <span className="badge" aria-label={`รอคุณตอบ ${badge} รายการ`}>
                {badge}
              </span>
            ) : null}
          </span>
          <span>{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}
