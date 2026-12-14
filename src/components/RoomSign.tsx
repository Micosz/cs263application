// เลขป้ายห้องชุดเดียวกับต้นแบบ รหัสผสมและชื่อห้องยาวแสดงเป็นข้อความเต็ม
const digits = [
  "M3 13Q3 3 14 3T25 13V35Q25 45 14 45T3 35Z",
  "M4 11L16 4V45M6 45H26",
  "M3 15V13Q3 3 14 3T25 13C25 20 23 21 16 27L3 40V45H26",
  "M3 12Q3 3 14 3T25 13Q25 23 15 23H10M15 23Q25 23 25 34T14 45Q3 45 3 35",
  "M21 48V3H18L3 30V34H29",
  "M26 3H5L4 22Q9 18 15 18Q25 18 25 30V34Q25 45 14 45Q3 45 3 35",
  "M25 12Q25 3 14 3T3 14V34Q3 45 14 45T25 34V30Q25 20 14 20T3 30",
  "M1 3H25V7L10 47",
  "M14 23Q4 23 4 13T14 3T24 13T14 23Q3 23 3 34T14 45T25 34T14 23Z",
  "M3 36Q3 45 14 45T25 34V14Q25 3 14 3T3 14V18Q3 28 14 28T25 18",
];

export function RoomNumber({ code }: { code: string }) {
  if (!/^\d{1,4}$/.test(code)) return <strong className="room-code">{code}</strong>;
  return (
    <strong className="room-code">
      <span className="sr-only">{code}</span>
      <svg aria-hidden="true" viewBox={`-1 -1 ${35 * code.length - 3} 50`} fill="none" stroke="currentColor" strokeWidth="6.2">
        {Array.from(code, (n, i) => <path key={i} transform={`translate(${i * 35} 0)`} d={digits[Number(n)]} />)}
      </svg>
    </strong>
  );
}

/** ป้ายห้องขนาดเล็กในรายการ ใช้เลขชุดเดียวกับป้ายหน้าหลัก */
export function RoomBadge({ code, large }: { code: string; large?: boolean }) {
  return (
    <span className={large ? "room-badge large" : "room-badge"}>
      <RoomNumber code={code} />
    </span>
  );
}
