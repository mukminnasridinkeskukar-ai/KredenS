"use client";
import { SimpleCrud } from "@/components/SimpleCrud";
import { Badge } from "@/components/ui";
import type { Profession } from "@/lib/types";

export default function SuperadminProfesiPage() {
  return (
    <SimpleCrud<Profession>
      title="Profesi"
      subtitle="Daftar profesi Tenaga Medis dan Tenaga Kesehatan (UU 17/2023) yang dapat mengajukan kredensial"
      table="professions"
      importKey="code"
      importFields={[
        { csv: "Kode", key: "code", required: true },
        { csv: "Nama Profesi", key: "name", required: true },
        { csv: "Kategori", key: "category", required: true },
        { csv: "Status Aktif", key: "is_active" },
      ]}
      importSample={{ code: "TLM", name: "Ahli Teknologi Laboratorium Medik", category: "tenaga_kesehatan", is_active: "true" }}
      orderBy="name"
      searchKeys={["code", "name"]}
      labelFn={(r) => r.name}
      columns={[
        { key: "code", header: "Kode", sortValue: (r) => r.code },
        { key: "name", header: "Nama Profesi", sortValue: (r) => r.name },
        { key: "category", header: "Kategori", render: (r) => (
          <Badge tone={r.category === "tenaga_medis" ? "bg-teal-50 text-teal-700 border-teal-200" : "bg-sky-50 text-sky-700 border-sky-200"}>
            {r.category === "tenaga_medis" ? "Tenaga Medis" : "Tenaga Kesehatan"}
          </Badge>
        ) },
        { key: "is_active", header: "Status", render: (r) => (
          <Badge tone={r.is_active ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-100 text-slate-600 border-slate-200"}>
            {r.is_active ? "Aktif" : "Nonaktif"}
          </Badge>
        ) },
      ]}
      fields={[
        { key: "code", label: "Kode", type: "text", required: true },
        { key: "name", label: "Nama Profesi", type: "text", required: true },
        { key: "category", label: "Kategori", type: "select", required: true, options: [
          { value: "tenaga_medis", label: "Tenaga Medis" },
          { value: "tenaga_kesehatan", label: "Tenaga Kesehatan" },
        ] },
        { key: "is_active", label: "Status Aktif", type: "checkbox" },
      ]}
      defaults={{ is_active: true }}
    />
  );
}
