import { StateCard, TopBar } from "@/components/bits";
import { Icon } from "@/components/Icon";
import { requireAdmin } from "@/lib/auth";
import { toBangkokInput } from "@/lib/bangkok-time";
import { AppError } from "@/lib/errors";
import { getRoundForAdmin } from "@/services/rounds";
import { RoundForm } from "../../RoundForm";
import { DeleteRound } from "../RoundActions";

export const metadata = { title: "แก้ไขรอบทบทวน" };

/** แก้ไขชื่อและวันเวลาของรอบ (วันเริ่มล็อกเมื่อรอบเริ่มแล้ว) และลบรอบที่ยังไม่เริ่ม */
export default async function EditRoundPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const { id } = await params;
  let round: Awaited<ReturnType<typeof getRoundForAdmin>>;
  try {
    round = await getRoundForAdmin(admin, id);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    return (
      <>
        <TopBar title="แก้ไขรอบทบทวน" back="/admin/rounds" />
        <StateCard title="ไม่พบรอบทบทวน" message={e.message} action={{ href: "/admin/rounds", label: "กลับไปรายการรอบ" }} />
      </>
    );
  }
  return (
    <>
      <TopBar title="แก้ไขรอบทบทวน" back={`/admin/rounds/${round.id}`} />
      <div className="content narrow pad" style={{ paddingTop: 16 }}>
        <RoundForm
          roundId={round.id}
          startLocked={round.startLocked}
          initial={{ name: round.name, startsAt: toBangkokInput(round.startsAt), endsAt: toBangkokInput(round.endsAt) }}
        />
        {round.reviewCount > 0 ? (
          <p className="note" style={{ margin: "12px 4px 0", fontSize: 14 }}>
            <Icon name="info" size={18} />
            <span>รอบนี้มีผลทบทวนแล้ว {round.reviewCount} รายการ ตั้งวันเวลาปิดรอบก่อนผลล่าสุดไม่ได้ และลบรอบนี้ไม่ได้</span>
          </p>
        ) : null}
        {round.canDelete ? (
          <div style={{ marginTop: 16 }}>
            <DeleteRound roundId={round.id} name={round.name} />
          </div>
        ) : null}
      </div>
    </>
  );
}
