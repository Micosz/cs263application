"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Icon } from "@/components/Icon";

/** ตัวกรองแบบเลือก (เปลี่ยนค่าแล้วอัปเดต query string ของหน้าเดิม) */
export function SelectFilter({
  name,
  label,
  allLabel,
  options,
}: {
  name: string;
  label: string;
  allLabel: string;
  options: { value: string; label: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const value = sp.get(name) ?? "";
  return (
    <label className="pill" style={{ paddingRight: 10 }} aria-pressed={!!value}>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => {
          const next = new URLSearchParams(sp.toString());
          if (e.target.value) next.set(name, e.target.value);
          else next.delete(name);
          next.delete("limit");
          const s = next.toString();
          router.push(s ? `${pathname}?${s}` : pathname);
        }}
      >
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="chevronDown" size={15} stroke={2.4} />
    </label>
  );
}
