// ภาพลายเส้นตามประเภทครุภัณฑ์ ประเภทที่ไม่มีภาพของตัวเองใช้กล่อง
const sketches = {
  projector: (
    <>
      <path fill="#eeeae2" d="M4 31 38 10Q41 8 45 9L107 17Q111 18 111 22V45Q111 47 108 49L80 70 5 58Q3 57 3 54V35Z" />
      <path fill="white" d="M4 31 38 10Q41 8 45 9L107 17Q110 17 110 20L79 43Z" />
      <path fill="#f7f4ed" d="M4 32 79 43V70L5 58Q3 57 3 54V35Z" />
      <path d="M8 59v4l9 1v-3M62 68v4l10 1v-4M105 51v3l-7 5v-3M20 31l9-6 16 2-9 6zM65 15l-3 2 18 2 3-2" fill="#373533" />
      <path d="M80 48l30-22M4 37l9 1m24 3 41 7" strokeWidth="1" />
      <g transform="translate(25 48) skewY(8)">
        <circle r="12" fill="white" />
        <circle r="9.2" fill="#2e2d2b" />
        <circle r="5.4" stroke="#eee9de" strokeWidth="1" />
        <circle cx="-3.7" cy="-3" r="1.8" fill="white" />
      </g>
      <path d="M42 46v12m4-11v12m4-12v13m4-12v13m4-12v12m4-11v12m4-12v13m4-12v12m4-11v11M84 49v12m4-15v12m4-15v12m4-15v12m4-15v12m4-15v12M54 24l-6 4m10-3-6 4m10-3-6 4m10-4-6 4m10-3-6 4m10-3-6 4m10-4-6 4" strokeWidth="1.4" />
    </>
  ),
  laptop: (
    <>
      <path fill="#eeeae2" d="M19 6h76v48l14 14v5H5v-5l14-14z" />
      <path fill="white" d="M24 11h66v38H24z" />
      <path d="M5 68h104M19 54h76M22 58h70M18 62h78M46 70h22" />
      <path d="m32 32 11-11m-8 16 18-18" stroke="#958f86" />
    </>
  ),
  monitor: (
    <>
      <path fill="#eeeae2" d="M8 6h99v54H8zM51 60h13v9l11 4H40l11-4z" />
      <path fill="white" d="M12 10h91v44H12z" />
      <path d="M96 57h4M22 33l12-12m-8 17 20-20" />
    </>
  ),
  desktop: (
    <>
      <path fill="#eeeae2" d="M5 15h71v43H5zM35 58h11v9l9 4H26l9-4zM82 6h27v66H82z" />
      <path fill="white" d="M9 19h63v34H9zM86 12h19v6H86z" />
      <path d="M87 45h17m-17 5h17m-17 5h17m-17 5h17m-17 5h17" />
      <circle cx="96" cy="30" r="3" />
    </>
  ),
  ups: (
    <>
      <path fill="#eeeae2" d="M25 16 49 5l44 6v51L70 75 25 68z" />
      <path fill="white" d="m25 16 45 6 23-11-44-6z" />
      <path d="M70 22v53M32 28l31 4v15l-31-4zM32 51l30 4m-30 1 30 4m-30 1 30 4M77 31v24m5-27v24m5-26v24" />
    </>
  ),
  printer: (
    <>
      <path fill="white" d="M29 6h57v29H29z" />
      <path fill="#eeeae2" d="M28 22h59l13 10v29H15V32z" />
      <path d="M15 32h85M23 39h12M24 61V47h67v14" />
      <path fill="white" d="M31 52h53l6 21H25z" />
      <path d="M37 58h41m-42 5h43" />
    </>
  ),
  chair: (
    <>
      <path fill="#eeeae2" d="M35 8Q58 2 80 8L76 34Q57 38 39 34zM30 45Q57 38 85 45v6H30z" />
      <path d="M54 36v5m7-5v5M38 44l-7-13H20m57 13 7-13h11M56 51v15l-21 5m24-20v15l21 5M57 66v6" strokeWidth="3" />
      <circle cx="34" cy="73" r="2.5" /><circle cx="58" cy="74" r="2.5" /><circle cx="81" cy="73" r="2.5" />
    </>
  ),
  generic: <path fill="#eeeae2" d="M21 24 57 7l36 17v34L57 75 21 58zM21 24l36 17 36-17M57 41v34M40 15l36 17v12" />,
};

export function Sketch({ type, className }: { type: string; className?: string }) {
  const key = Object.hasOwn(sketches, type) ? (type as keyof typeof sketches) : "generic";
  return (
    <svg className={className} viewBox="0 0 115 80" fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.75" aria-hidden="true">
      {sketches[key]}
    </svg>
  );
}
