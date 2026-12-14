import { SiteHeader } from "@/components/Nav";
import { requireUser } from "@/lib/auth";
import { shortName } from "@/lib/format";
import { isAdmin } from "@/services/permissions";
import { countIncomingPending } from "@/services/queries";

export default async function MainLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const badge = await countIncomingPending(user.id);
  return (
    <div className="shell">
      <SiteHeader badge={badge} name={shortName(user.fullName)} isAdmin={isAdmin(user)} />
      <main className="main">{children}</main>
    </div>
  );
}
