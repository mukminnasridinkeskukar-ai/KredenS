"use client";
import { SimpleCrud } from "@/components/SimpleCrud";
import { Badge } from "@/components/ui";
import type { Announcement } from "@/lib/types";

export default function SuperadminPengumumanPage() {
  return (
    <SimpleCrud<Announcement>
      title="Pengumuman"
      subtitle="Pengumuman dan informasi yang tampil di dashboard publik dan dashboard role terkait"
      table="announcements"
      orderBy="created_at"
      searchKeys={["title"]}
      labelFn={(r) => r.title}
      columns={[
        { key: "title", header: "Judul", sortValue: (r) => r.title },
        { key: "category", header: "Kategori" },
        { key: "is_pinned", header: "Penting", render: (r) => r.is_pinned ? "Ya" : "-" },
        { key: "is_published", header: "Publikasi", render: (r) => (
          <Badge tone={r.is_published ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-100 text-slate-600 border-slate-200"}>
            {r.is_published ? "Terbit" : "Draft"}
          </Badge>
        ) },
        { key: "publish_at", header: "Tgl Terbit", sortValue: (r) => r.publish_at },
      ]}
      fields={[
        { key: "title", label: "Judul", type: "text", required: true, colSpan: true },
        { key: "body", label: "Isi Pengumuman", type: "textarea", required: true },
        { key: "category", label: "Kategori", type: "select", options: [
          { value: "pengumuman", label: "Pengumuman" },
          { value: "informasi", label: "Informasi" },
          { value: "jadwal", label: "Jadwal" },
          { value: "regulasi", label: "Regulasi" },
        ] },
        { key: "publish_at", label: "Tanggal Terbit", type: "datetime" },
        { key: "expires_at", label: "Berakhir (opsional)", type: "datetime" },
        { key: "is_pinned", label: "Sematkan", type: "checkbox" },
        { key: "is_published", label: "Terbitkan", type: "checkbox" },
      ]}
      defaults={{ category: "pengumuman", is_published: true, is_pinned: false }}
    />
  );
}
