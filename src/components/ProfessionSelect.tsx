"use client";
import { Select } from "@/components/ui";
import { PROFESSION_CATEGORY_LABEL } from "@/lib/constants";

/** Pilihan profesi dikelompokkan: Tenaga Medis / Tenaga Kesehatan (semua ber-STR & SIP). */
export function ProfessionSelect({
  value, onChange, options, required, disabled, placeholder = "- Pilih Profesi -",
}: {
  value: string;
  onChange: (v: string) => void;
  options: { id: string; name: string; category: string }[];
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
}) {
  const groups = ["tenaga_medis", "tenaga_kesehatan"]
    .map((c) => ({ c, items: options.filter((p) => p.category === c) }))
    .filter((g) => g.items.length > 0);
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} required={required} disabled={disabled}>
      <option value="">{placeholder}</option>
      {groups.map((g) => (
        <optgroup key={g.c} label={PROFESSION_CATEGORY_LABEL[g.c] ?? g.c}>
          {g.items.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </optgroup>
      ))}
    </Select>
  );
}
