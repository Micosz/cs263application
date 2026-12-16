import Link from "next/link";
import { EntryBrand, StateCard } from "@/components/bits";
import { Icon } from "@/components/Icon";
import { safeNext } from "@/lib/safe-next";
import { getPendingLine } from "@/lib/session";
import { selfSignupEnabled } from "@/services/self-signup";
import { LinkForm } from "./LinkForm";

export const metadata = { title: "เชื่อมบัญชี" };

export default async function LinkPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const pending = await getPendingLine();
  return (
    <div className="entry">
      <main className="entry-body">
        <EntryBrand>
          <Link href="/login" className="icon-btn" aria-label="ปิด"><Icon name="close" stroke={2.2} /></Link>
        </EntryBrand>
        {pending ? (
          <LinkForm lineName={pending.name} next={next} allowSignup={selfSignupEnabled()} />
        ) : (
          <StateCard
            title="LINE นี้ยังไม่เชื่อมบัญชี"
            message="หมดเวลาเชื่อมบัญชี หรือยังไม่ได้เข้าสู่ระบบด้วย LINE กรุณาเข้าสู่ระบบด้วย LINE อีกครั้ง แล้วระบบจะพากลับมาหน้านี้"
            action={{ href: `/login?next=${encodeURIComponent(next)}`, label: "เข้าสู่ระบบด้วย LINE" }}
          />
        )}
      </main>
    </div>
  );
}
