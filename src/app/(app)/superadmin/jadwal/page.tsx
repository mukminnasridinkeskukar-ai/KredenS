"use client";
import { useEffect, useState } from "react";
import { SimpleCrud } from "@/components/SimpleCrud";
import { Badge } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import { SCHEDULE_TYPE_LABEL } from "@/lib/constants";
import type { Profession, Schedule } from "@/lib/types";

const AUDIENCE_OPTIONS = [
  { value: "publik", label: "Publik (landing page)" },
  { value: "asesi", label: "Asesi" },
  { value: "asesor", label: "Asesor" },
  { value: "operator", label: "Operator" },
  { value: "kepala_puskesmas", label: "Kepala Puskesmas" },
];

export default function SuperadminJadwalPage() {
  const [profOptions, setProfOptions] = useState<{ value: string; label: string }[]>([]);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.from("professions").select("id, name").order("name").then(({ data }) => {
      setProfOptions(((data as Profession[]) ?? []).map((p) => ({ value: p.id, label: p.name })));
    });
  }, []);

  return (
    <SimpleCrud<Schedule>
      title="Jadwal"
      subtitle="Jadwal pengajuan, pemeriksaan administrasi, penilaian, kredensialing, dan tahapan lanjutan — audiens publik tampil di landing page"
      table="schedules"
      orderBy="start_time"
      searchKeys={["title", "location"]}
      labelFn={(r) => r.title}
      columns={[
        { key: "title", header: "Judul", sortValue: (r) => r.title },
        { key: "type", header: "Jenis", render: (r) => SCHEDULE_TYPE_LABEL[r.type] ?? r.type },
        { key: "audience", header: "Audiens" },
        { key: "start_time", header: "Mulai", sortValue: (r) => r.start_time },
        { key: "status", header: "Status", render: (r) => (
          <Badge tone={r.status === "dibatalkan" ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-emerald-50 text-emerald-700 border-emerald-200"}>{r.status}</Badge>
        ) },
      ]}
      fields={[
        { key: "title", label: "Judul", type: "text", required: true, colSpan: true },
        { key: "type", label: "Jenis", type: "select", options: Object.entries(SCHEDULE_TYPE_LABEL).map(([v, l]) => ({ value: v, label: l })) },
        { key: "audience", label: "Audiens", type: "select", options: AUDIENCE_OPTIONS },
        { key: "start_time", label: "Waktu Mulai", type: "datetime", required: true },
        { key: "end_time", label: "Waktu Selesai", type: "datetime" },
        { key: "location", label: "Lokasi", type: "text" },
        { key: "description", label: "Deskripsi", type: "textarea" },
        { key: "status", label: "Status", type: "select", options: [
          { value: "terjadwal", label: "Terjadwal" },
          { value: "berlangsung", label: "Berlangsung" },
          { value: "selesai", label: "Selesai" },
          { value: "dibatalkan", label: "Dibatalkan" },
        ] },
      ]}
      defaults={{ status: "terjadwal", audience: "publik", type: "lainnya" }}
    />
  );
}
