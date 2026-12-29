"use client";
import { useEffect, useMemo, useState } from "react";
import { Input, Select } from "@/components/ui";
import { FACILITY_TYPE_LABEL, FACILITY_TYPE_ORDER, facilityTypeLabel } from "@/lib/constants";
import type { Facility } from "@/lib/types";

export type FacilityOption = Pick<Facility, "id" | "name" | "type" | "sub_district">;

function optionText(f: FacilityOption): string {
  return f.sub_district ? `${f.name} — Kec. ${f.sub_district}` : f.name;
}

/**
 * Pilihan fasilitas kesehatan dikelompokkan menurut jenis (Puskesmas, Rumah
 * Sakit, Klinik, Apotek, Tempat Praktik Mandiri, Balai Kesehatan, dll) dengan
 * kotak pencarian — dipakai pada registrasi, profil asesi, dan manajemen pengguna.
 */
export function FacilitySelect({
  value, onChange, options, required, disabled, placeholder = "- Pilih Fasilitas -",
}: {
  value: string;
  onChange: (v: string) => void;
  options: FacilityOption[];        // hanya yang aktif, sudah diurutkan
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [q, setQ] = useState("");
  const [showSearch, setShowSearch] = useState(false);

  const grouped = useMemo(() => {
    const qn = q.trim().toLowerCase();
    const byType = new Map<string, FacilityOption[]>();
    for (const f of options) {
      if (qn && !`${f.name} ${f.sub_district ?? ""} ${f.type}`.toLowerCase().includes(qn)) continue;
      if (!byType.has(f.type)) byType.set(f.type, []);
      byType.get(f.type)!.push(f);
    }
    return FACILITY_TYPE_ORDER.concat([...byType.keys()].filter((t) => !FACILITY_TYPE_ORDER.includes(t)))
      .filter((t) => byType.has(t))
      .map((t) => ({ type: t, label: FACILITY_TYPE_LABEL[t] ?? facilityTypeLabel(t), items: byType.get(t)! }));
  }, [options, q]);

  // Tampilkan pencarian hanya bila daftar cukup panjang (mis. 32 Puskesmas + fasilitas lain)
  useEffect(() => { setShowSearch(options.length > 12); }, [options.length]);

  return (
    <div className="space-y-1.5">
      {showSearch && (
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari nama fasilitas / kecamatan…"
          autoComplete="off"
          aria-label="Cari fasilitas kesehatan"
        />
      )}
      <Select value={value} onChange={(e) => onChange(e.target.value)} required={required} disabled={disabled}>
        <option value="">{placeholder}</option>
        {grouped.map((g) => (
          <optgroup key={g.type} label={g.label}>
            {g.items.map((f) => (
              <option key={f.id} value={f.id}>{optionText(f)}</option>
            ))}
          </optgroup>
        ))}
      </Select>
      {q.trim() !== "" && grouped.length === 0 && (
        <p className="text-xs text-amber-700">Tidak ada fasilitas yang cocok. Hubungi admin bila fasilitas Anda belum terdaftar.</p>
      )}
      {value && !options.some((f) => f.id === value) && (
        <p className="text-xs text-amber-700">Fasilitas yang tersimpan tidak aktif/tersedia — pilih ulang.</p>
      )}
    </div>
  );
}
