import Link from "next/link";
import type { ReactNode } from "react";
import { initialOf } from "@/lib/format";
import { Icon } from "./Icon";
import { Sketch } from "./Sketch";

/** วงกลมอักษรย่อของบุคคล ใช้สีเดียวกันทุกคนตามหน้าหลัก */
export function Avatar({ person, size = 44 }: { person: { fullName: string }; size?: number }) {
  return (
    <span aria-hidden="true" className="avatar" style={{ width: size, height: size, fontSize: Math.round(size * 0.48) }}>
      {initialOf(person.fullName)}
    </span>
  );
}

/** คำขอแบบข้อความแชต: ผู้ส่ง เวลา แล้วตามด้วยข้อความและฉลากที่แนบมา (from = ชื่อเต็ม ใช้ทำอักษรย่อ) */
export function Thread({ from, name, when, dateTime, children }: { from: string; name: string; when: string; dateTime?: string; children: ReactNode }) {
  return (
    <article className="thread">
      <span className="initial" aria-hidden="true">{initialOf(from)}</span>
      <div>
        <div className="byline">
          <h3>{name}</h3>
          <time dateTime={dateTime}>{when}</time>
        </div>
        {children}
      </div>
    </article>
  );
}

/** ภาพลายเส้นตามประเภทครุภัณฑ์ในรายการ */
export function Thumb({ type, size = 52 }: { type: string; size?: 48 | 52 | 56 | 60 }) {
  return (
    <span className={`thumb s${size}`}>
      <Sketch type={type} />
    </span>
  );
}

/** หัวหน้าที่มีปุ่มย้อนกลับหรือปิด */
export function TopBar({
  title,
  back,
  close,
  right,
}: {
  title: string;
  back?: string;
  close?: string;
  right?: ReactNode;
}) {
  const href = back ?? close;
  return (
    <header className="topbar">
      {href ? (
        <Link href={href} className="icon-btn" aria-label={close ? "ปิด" : "ย้อนกลับ"}>
          <Icon name={close ? "close" : "back"} stroke={2.2} />
        </Link>
      ) : (
        <span className="topbar-gap" />
      )}
      <h1>{title}</h1>
      {right}
    </header>
  );
}

export function PageHead({ title, sub }: { title: string; sub?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {sub ? <p>{sub}</p> : null}
      </div>
    </header>
  );
}

/** สถานะสำคัญจากหน้า "สถานะและข้อความสำคัญ" ของดีไซน์ */
export function StateCard({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="state-card" role="status">
      <h2>{title}</h2>
      <p>{message}</p>
      {action ? (
        <Link href={action.href} className="btn secondary sm">
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

/** ตราและชื่อหน่วยงานในหน้าที่ยังไม่เข้าสู่ระบบ */
export function EntryBrand({ children }: { children?: ReactNode }) {
  return (
    <div className="entry-brand">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/tu-seal.png" alt="ตรามหาวิทยาลัยธรรมศาสตร์" width={52} height={52} />
      <div>
        <b>มหาวิทยาลัยธรรมศาสตร์</b>
        สาขาวิชาวิทยาการคอมพิวเตอร์
      </div>
      {children}
    </div>
  );
}
