"use client";
import { SimpleCrud } from "@/components/SimpleCrud";
import { Badge } from "@/components/ui";
import type { CredentialingPeriod } from "@/lib/types";

export default function SuperadminPeriodePage() {
  return (
    <SimpleCrud<CredentialingPeriod>
      title="Periode Kredensial"
      subtitle="Periode pengajuan kredensial dan rekredensial yang ditetapkan Dinkes"
      table="credentialing_periods"
      importKey="code"
      importFields={[
        { csv: "Kode", key: "code", required: true },
        { csv: "Nama Periode", key: "name", required: true },
        { csv: "Tanggal Mulai", key: "start_date" },
        { csv: "Tanggal Selesai", key: "end_date" },
        { csv: "Status", key: "status" },
        { csv: "Deskripsi", key: "description" },
      ]}
      importSample={{ code: "PER-2027-1", name: "Periode Kredensial 2027-1", start_date: "2027-01-01", end_date: "2027-06-30", status: "aktif", description: "Periode reguler" }}
      orderBy="start_date"
      searchKeys={["code", "name"]}
      labelFn={(r) => r.name}
      columns={[
        { key: "code", header: "Kode", sortValue: (r) => r.code },
        { key: "name", header: "Nama Periode", sortValue: (r) => r.name },
        { key: "start_date", header: "Mulai", sortValue: (r) => r.start_date ?? "" },
        { key: "end_date", header: "Selesai", sortValue: (r) => r.end_date ?? "" },
        { key: "status", header: "Status", render: (r) => (
          <Badge tone={r.status === "aktif" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-100 text-slate-600 border-slate-200"}>
            {r.status}
          </Badge>
        ) },
      ]}
      fields={[
        { key: "code", label: "Kode", type: "text", required: true, hint: "cth: PER-2026-1" },
        { key: "name", label: "Nama Periode", type: "text", required: true },
        { key: "start_date", label: "Tanggal Mulai", type: "date" },
        { key: "end_date", label: "Tanggal Selesai", type: "date" },
        { key: "status", label: "Status", type: "select", options: [
          { value: "aktif", label: "Aktif" },
          { value: "tidak_aktif", label: "Tidak Aktif" },
          { value: "selesai", label: "Selesai" },
        ] },
        { key: "description", label: "Deskripsi", type: "textarea" },
      ]}
      defaults={{ status: "aktif" }}
    />
  );
}
