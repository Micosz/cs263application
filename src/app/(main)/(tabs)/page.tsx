import Link from "next/link";
import { AssetLabel } from "@/components/AssetLabel";
import { RoomNumber } from "@/components/RoomSign";
import { Thread, Thumb } from "@/components/bits";
import { Icon } from "@/components/Icon";
import { requireUser } from "@/lib/auth";
import { fmtDate, fmtDay, fmtTime, shortName } from "@/lib/format";
import { getHomeSummary, getNextRound, type RequestRow } from "@/services/queries";

export const metadata = { title: "หน้าหลัก" };

function RequestMessage({ request }: { request: RequestRow }) {
  const { asset, reason, fromRoomCode, toRoomCode } = request;
  return (
    <div className="request">
      {reason && <p className="bubble">{reason}</p>}
      <Link className="label-card" href={`/requests/${request.id}`}>
        <AssetLabel asset={asset} />
        <span className="label-foot">
          <span className="route">
            ห้อง {fromRoomCode}
            {toRoomCode && (
              <>
                <Icon name="arrowRight" size={16} />
                <span className="sr-only">ไปยัง</span>
                ห้อง {toRoomCode}
              </>
            )}
          </span>
          <span className="action">
            ดูและตอบคำขอ <Icon name="chevronRight" size={16} />
          </span>
        </span>
      </Link>
    </div>
  );
}

function SenderThread({ items }: { items: RequestRow[] }) {
  const first = items[0];
  const { from, createdAt } = first;
  return (
    <Thread from={from.fullName} name={shortName(from.fullName)} when={`${fmtDay(createdAt)} ${fmtTime(createdAt)}`} dateTime={createdAt.toISOString()}>
      {items.length === 1 ? (
        <RequestMessage request={first} />
      ) : (
        <details>
          <summary>
            <span className="item-body">
              <strong>ส่งต่อให้คุณ {items.length} รายการ</strong>
              <span className="preview">{items.slice(0, 2).map((r) => r.asset.name).join(", ")}</span>
            </span>
            <Icon name="chevronDown" size={20} />
          </summary>
          {items.map((r) => <RequestMessage key={r.id} request={r} />)}
        </details>
      )}
    </Thread>
  );
}

export default async function HomePage() {
  const user = await requireUser();
  const [s, next] = await Promise.all([getHomeSummary(user), getNextRound()]);
  const left = s.total - s.reviewed;

  // คงลำดับผู้ส่งตามคำขอล่าสุด
  const bySender = new Map<string, RequestRow[]>();
  for (const request of s.requests) {
    const group = bySender.get(request.from.id);
    if (group) group.push(request);
    else bySender.set(request.from.id, [request]);
  }

  return (
    <div className="home-page">
      <form action="/assets" role="search" className="search">
        <Icon name="search" size={21} />
        <input name="q" placeholder="ค้นหาเลขครุภัณฑ์ ชื่อ หรือห้อง" aria-label="ค้นหาเลขครุภัณฑ์ ชื่อ หรือห้อง" enterKeyHint="search" />
      </form>

      <div className="home-columns">
        {bySender.size > 0 && (
          <section className="home-inbox">
            <h2>รอคุณตอบ</h2>
            {Array.from(bySender, ([id, items]) => <SenderThread key={id} items={items} />)}
          </section>
        )}

        <section className="home-rooms">
          <div className="label-row">
            <h2>ห้องที่คุณดูแล</h2>
            <span>{s.total} รายการ</span>
          </div>
          {s.rooms.length ? (
            <div className="room-grid">
              {s.rooms.map((room) => (
                <Link
                  key={room.roomId}
                  href={`/mine?tab=all#room-${encodeURIComponent(room.code)}`}
                  className={room.code.length > 5 ? "room-tile room-tile-long" : "room-tile"}
                >
                  <span className="room-top">
                    ห้อง <Icon name="signArrow" size={18} />
                  </span>
                  <RoomNumber code={room.code} />
                  <span className="room-count">{room.n} รายการ</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="home-caption">ยังไม่มีครุภัณฑ์ที่คุณรับผิดชอบ</p>
          )}

          {s.round && s.total > 0 && (
            <div className="home-review">
              <div className="label-row">
                <strong>{left ? `ทบทวนอีก ${left} รายการ` : "ทบทวนครบแล้ว"}</strong>
                <span>ปิดรอบ {fmtDay(s.round.endsAt)}</span>
              </div>
              <div
                className="progress"
                role="progressbar"
                aria-label={`ทบทวนแล้ว ${s.reviewed} จาก ${s.total}`}
                aria-valuenow={s.reviewed}
                aria-valuemin={0}
                aria-valuemax={s.total}
              >
                <div style={{ width: `${Math.round((s.reviewed / s.total) * 100)}%` }} />
              </div>
              {left > 0 && (
                <>
                  <div className="home-todo" aria-hidden="true">
                    {s.todo.slice(0, 5).map((a) => <Thumb key={a.id} type={a.type} size={48} />)}
                  </div>
                  <Link href="/review" className="action">
                    เริ่มทบทวน <Icon name="chevronRight" size={18} />
                  </Link>
                </>
              )}
            </div>
          )}
          {!s.round && (
            <p className="home-next">
              {next ? (
                <>
                  <span><Icon name="calendar" size={18} /> รอบทบทวนถัดไป</span>
                  <time dateTime={next.startsAt.toISOString()}>{fmtDate(next.startsAt)}</time>
                </>
              ) : "ยังไม่มีกำหนดรอบทบทวน"}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
