import { TopBar } from "@/components/bits";
import { requireAdmin } from "@/lib/auth";
import { RoundForm } from "../RoundForm";

export const metadata = { title: "เพิ่มรอบทบทวน" };

export default async function NewRoundPage() {
  await requireAdmin();
  return (
    <>
      <TopBar title="เพิ่มรอบทบทวน" close="/admin/rounds" />
      <div className="content narrow fill">
        <RoundForm />
      </div>
    </>
  );
}
