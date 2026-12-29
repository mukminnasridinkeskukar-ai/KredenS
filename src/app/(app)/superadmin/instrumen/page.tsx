"use client";
import { useEffect, useState } from "react";
import { SimpleCrud } from "@/components/SimpleCrud";
import { Badge } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import type { AssessmentInstrument, Profession } from "@/lib/types";

export default function SuperadminInstrumenPage() {
  const [profOptions, setProfOptions] = useState<{ value: string; label: string }[]>([]);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.from("professions").select("id, name").order("name").then(({ data }) => {
      setProfOptions(((data as Profession[]) ?? []).map((p) => ({ value: p.id, label: p.name })));
    });
  }, []);

  return (
    <SimpleCrud<AssessmentInstrument>
      title="Instrumen Penilaian"
      subtitle="Komponen instrumen disusun berdasarkan aspek penilaian kredensial/rekredensial Permenkes 13/2025 Pasal 180 ayat (5)-(6). Rubrik penilaian tiap instrumen telah dikonfigurasi — untuk penyesuaian struktur rubrik, hubungi pengelola teknis sistem."
      table="assessment_instruments"
      importKey="code"
      importFields={[
        { csv: "Kode", key: "code", required: true },
        { csv: "Nama Instrumen", key: "name", required: true },
        { csv: "Kategori", key: "category" },
        { csv: "Deskripsi", key: "description" },
        { csv: "Versi", key: "version" },
        { csv: "Status Aktif", key: "is_active" },
      ]}
      importSample={{ code: "INS-PK2", name: "Instrumen Kredensialing Dokter Gigi", category: "umum", description: "Rubrik penilaian dokter gigi", version: "1", is_active: "true" }}
      orderBy="code"
      searchKeys={["code", "name"]}
      labelFn={(r) => r.name}
      columns={[
        { key: "code", header: "Kode", sortValue: (r) => r.code },
        { key: "name", header: "Nama Instrumen", sortValue: (r) => r.name },
        { key: "category", header: "Kategori" },
        { key: "version", header: "Versi", sortValue: (r) => r.version },
        { key: "is_active", header: "Status", render: (r) => (
          <Badge tone={r.is_active ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-100 text-slate-600 border-slate-200"}>
            {r.is_active ? "Aktif" : "Nonaktif"}
          </Badge>
        ) },
      ]}
      fields={[
        { key: "code", label: "Kode", type: "text", required: true },
        { key: "name", label: "Nama Instrumen", type: "text", required: true },
        { key: "category", label: "Kategori", type: "text", hint: "cth: umum" },
        { key: "profession_id", label: "Khusus Profesi", type: "select", options: profOptions, hint: "Kosongkan bila berlaku umum" },
        { key: "description", label: "Deskripsi", type: "textarea" },
        { key: "components", label: "Komponen Rubrik (teknis)", type: "textarea", hint: "Rubrik penilaian telah dikonfigurasi sistem — biarkan apa adanya bila tidak yakin" },
        { key: "version", label: "Versi", type: "number" },
        { key: "is_active", label: "Status Aktif", type: "checkbox" },
      ]}
      defaults={{ category: "umum", version: 1, is_active: true, components: "[]" }}
    />
  );
}
