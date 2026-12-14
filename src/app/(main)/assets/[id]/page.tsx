import Link from "next/link";
import { AssetLabel } from "@/components/AssetLabel";
import { Avatar, StateCard, TopBar } from "@/components/bits";
import { Icon } from "@/components/Icon";
import { RoomBadge } from "@/components/RoomSign";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { fmtDate, fmtDateShort, fmtDay, shortName } from "@/lib/format";
import { describeEvent, REVIEW_LABEL } from "@/lib/history";
import { getAssetDetail } from "@/services/queries";

export const metadata = { title: "ครุภัณฑ์" };

export default async function AssetDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ all?: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  let d: Awaited<ReturnType<typeof getAssetDetail>>;
  try {
    d = await getAssetDetail(user, id);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    return (
      <>
        <TopBar title="ครุภัณฑ์" back="/mine" />
        <StateCard
          title={e.status === 403 ? "ไม่มีสิทธิ์เข้าถึง" : "ไม่พบรายการ"}
          message={e.message}
          action={{ href: "/mine", label: "กลับไปครุภัณฑ์ของฉัน" }}
        />
      </>
    );
  }

  const { asset, room, custodian } = d;
  const isMe = custodian.id === user.id;
  const disposed = !!asset.disposedAt;
  const showAll = sp.all === "1";
  const history = d.history.map((h) => ({ ...h, ...describeEvent(h, user.id) }));

  const actions = d.canManage && !disposed ? (
    <>
      <Link href={`/assets/${asset.id}/manage`} className="btn secondary">
        <Icon name="swap" size={19} />
        ย้าย / ส่งต่อ
      </Link>
      {d.round ? (
        <Link href={`/review?asset=${asset.id}`} className="btn">
          ทบทวน
        </Link>
      ) : null}
    </>
  ) : null;

  const historyList = (limit?: number) => (
    <div className="list">
      {(limit ? history.slice(0, limit) : history).map((h) => (
        <div key={h.id} className="history-row">
          <time dateTime={h.createdAt.toISOString()}>{fmtDateShort(h.createdAt)}</time>
          <span style={{ minWidth: 0 }}>
            {h.text}
            {h.sub ? <span className="sub">{h.sub}</span> : null}
          </span>
        </div>
      ))}
      {!history.length ? <p className="empty">ยังไม่มีประวัติ</p> : null}
    </div>
  );

  return (
    <>
      <TopBar title="ครุภัณฑ์" back={isMe ? "/mine" : "/assets"} />
      <div className="content">
        <div className="desk-2">
          <div>
            <div className="pad detail-label">
              <div className="label-card hero">
                <AssetLabel asset={{ code: asset.code, name: asset.name, type: asset.typeKey }} heading />
                {disposed ? (
                  <div className="label-foot">
                    <span className="status-line tone-err">
                      <Icon name="warning" size={18} stroke={2.2} />
                      จำหน่ายออกแล้ว {fmtDate(asset.disposedAt!)}
                    </span>
                  </div>
                ) : d.round ? (
                  <div className="label-foot">
                    {d.roundReview ? (
                      <span className="status-line tone-ok">
                        <Icon name="check" size={18} stroke={2.4} />
                        ทบทวนแล้วในรอบนี้ {fmtDay(d.roundReview.at)} {REVIEW_LABEL[d.roundReview.result]}
                      </span>
                    ) : (
                      <span className="status-line tone-warn">
                        <Icon name="clock" size={18} stroke={2.2} />
                        ยังไม่ทบทวนในรอบนี้ ปิดรอบ {fmtDay(d.round.endsAt)}
                      </span>
                    )}
                  </div>
                ) : null}
              </div>
            </div>

            {disposed ? (
              <div className="alert err" role="status">
                <Icon name="warning" size={19} color="var(--red)" />
                <span>
                  <strong>จำหน่ายออกแล้ว</strong>
                  ไม่อยู่ในรายการครุภัณฑ์และการทบทวนแล้ว ย้ายหรือส่งต่อไม่ได้ ข้อมูลด้านล่างเป็นค่า ณ วันที่จำหน่าย
                  {asset.disposedReason ? ` เหตุผล: ${asset.disposedReason}` : ""}
                  {d.disposedBy?.fullName ? ` (โดย${d.disposedBy.fullName})` : ""}
                </span>
              </div>
            ) : null}

            {d.pending ? (
              <Link href={`/requests/${d.pending.id}`} className="alert">
                <Icon name="clock" size={19} color="var(--blue)" />
                <span>
                  <strong className="tone-info">
                    {d.pending.toUser.id === user.id ? "มีคำขอส่งต่อถึงคุณ" : `รอ${shortName(d.pending.toUser.fullName)}กดรับ`}
                  </strong>
                  ส่งเมื่อ {fmtDay(d.pending.createdAt)}
                  {d.pending.toRoomCode ? ` จะย้ายไปห้อง ${d.pending.toRoomCode} เมื่อกดรับ` : ""}
                  {" "}ระหว่างรอ ผู้ดูแลและห้องยังเป็นแบบเดิม
                </span>
              </Link>
            ) : null}

            <div className="list detail-facts">
              <div className="kv">
                <RoomBadge code={room.code} />
                <span className="kv-main">
                  <span className="k">อยู่ที่</span>
                  <span className="v">{room.name || `ห้อง ${room.code}`}</span>
                </span>
              </div>
              <div className="kv">
                <span className="kv-lead"><Avatar person={custodian} size={40} /></span>
                <span className="kv-main">
                  <span className="k">ผู้ดูแล</span>
                  <span className="v">
                    {custodian.fullName}
                    {isMe ? " (คุณ)" : ""}
                  </span>
                </span>
              </div>
              <div className="kv">
                <span className="kv-lead"><Icon name="check" /></span>
                <span className="kv-main">
                  <span className="k">ทบทวนครั้งล่าสุด</span>
                  <span className="v">
                    {d.lastReview ? `${fmtDate(d.lastReview.at)} ${REVIEW_LABEL[d.lastReview.result]}` : "ยังไม่เคยทบทวน"}
                  </span>
                </span>
              </div>
            </div>
            {actions ? <div className="desk-only"><div className="btn-row" style={{ marginTop: 16 }}>{actions}</div></div> : null}
            {user.role === "admin" ? (
              <div className="pad">
                <Link href={`/admin/assets/${asset.id}`} className="link-btn" style={{ marginTop: 8 }}>
                  <Icon name="wrench" size={18} /> จัดการในหน้าผู้ดูแลระบบ
                </Link>
              </div>
            ) : null}
          </div>

          <section>
            <h2 className="section-title">
              ประวัติ
              {history.length > 5 && !showAll ? (
                <Link href={`/assets/${asset.id}?all=1`} className="link-btn mobile-only" scroll={false}>
                  ดูทั้งหมด {history.length}
                </Link>
              ) : (
                <span className="count">{history.length} รายการ</span>
              )}
            </h2>
            <div className="mobile-only">{historyList(showAll ? undefined : 5)}</div>
            <div className="desk-only">{historyList()}</div>
          </section>
        </div>
      </div>
      {actions ? <div className="actionbar mobile-only">{actions}</div> : <div className="page-end" />}
    </>
  );
}
