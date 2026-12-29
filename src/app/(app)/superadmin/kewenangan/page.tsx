"use client";
import { useEffect, useState } from "react";
import { SimpleCrud } from "@/components/SimpleCrud";
import { Badge } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import type { ClinicalAuthorityItem, Profession } from "@/lib/types";

export default function SuperadminKewenanganPage() {
  const [profOptions, setProfOptions] = useState<{ value: string; label: string }[]>([]);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.from("professions").select("id, name").order("name").then(({ data }) => {
      setProfOptions(((data as Profession[]) ?? []).map((p) => ({ value: p.id, label: p.name })));
    });
  }, []);

  return (
    <SimpleCrud<ClinicalAuthorityItem>
      title="Item Kewenangan Klinis"
      subtitle="Daftar induk kewenangan klinis per profesi — dipilih pimpinan Puskesmas saat penetapan (Permenkes 13/2025 Ps.178). Sesuaikan dengan kebijakan dan standar profesi yang berlaku."
      table="clinical_authority_items"
      importKey="code"
      importFields={[
        { csv: "Kode", key: "code", required: true },
        { csv: "Nama Kewenangan", key: "name", required: true },
        { csv: "Kategori", key: "category" },
        { csv: "Tingkat Risiko", key: "risk_level" },
        { csv: "Deskripsi", key: "description" },
        { csv: "Status Aktif", key: "is_active" },
      ]}
      importSample={{ code: "KW-OP-01", name: "Operasi Minor Rawat Jalan", category: "klinis", risk_level: "tinggi", description: "Bedah minor di fasilitas rawat jalan", is_active: "true" }}
      orderBy="code"
      searchKeys={["code", "name"]}
      labelFn={(r) => r.name}
      columns={[
        { key: "code", header: "Kode", sortValue: (r) => r.code },
        { key: "name", header: "Kewenangan Klinis", sortValue: (r) => r.name },
        { key: "category", header: "Kategori" },
        { key: "risk_level", header: "Risiko" },
        { key: "is_active", header: "Status", render: (r) => (
          <Badge tone={r.is_active ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-100 text-slate-600 border-slate-200"}>
            {r.is_active ? "Aktif" : "Nonaktif"}
          </Badge>
        ) },
      ]}
      fields={[
        { key: "profession_id", label: "Profesi", type: "select", required: true, options: profOptions },
        { key: "code", label: "Kode", type: "text", required: true },
        { key: "name", label: "Nama Kewenangan", type: "text", required: true, colSpan: true },
        { key: "description", label: "Deskripsi / Lingkup", type: "textarea" },
        { key: "category", label: "Kategori", type: "text", hint: "cth: klinis, gawat_darurat, penunjang" },
        { key: "risk_level", label: "Tingkat Risiko", type: "select", options: [
          { value: "standar", label: "Standar" },
          { value: "tinggi", label: "Tinggi" },
        ] },
        { key: "is_active", label: "Status Aktif", type: "checkbox" },
      ]}
      defaults={{ is_active: true, risk_level: "standar" }}
    />
  );
}
