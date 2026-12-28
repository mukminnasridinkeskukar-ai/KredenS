"use client";
import { SimpleCrud } from "@/components/SimpleCrud";
import { Badge } from "@/components/ui";
import type { Regulation } from "@/lib/types";

export default function SuperadminRegulasiPage() {
  return (
    <SimpleCrud<Regulation>
      title="Regulasi"
      subtitle="Kelola dasar hukum yang tampil di landing page — jangan mengarang nomor pasal; cantumkan judul, nomor, tahun, status, dan sumber resmi"
      table="regulations"
      orderBy="year"
      searchKeys={["number", "title", "year"]}
      labelFn={(r) => r.number}
      columns={[
        { key: "number", header: "Nomor", sortValue: (r) => r.number },
        { key: "title", header: "Judul" },
        { key: "year", header: "Tahun", sortValue: (r) => r.year },
        { key: "status", header: "Status", render: (r) => (
          <Badge tone={r.status === "berlaku" ? "bg-emerald-50 text-emerald-700 border-emerald-200"
            : r.status === "perlu_verifikasi" ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-rose-50 text-rose-700 border-rose-200"}>
            {r.status === "berlaku" ? "BERLAKU" : r.status === "perlu_verifikasi" ? "PERLU VERIFIKASI" : "TIDAK BERLAKU"}
          </Badge>
        ) },
        { key: "official_source", header: "Sumber" },
      ]}
      fields={[
        { key: "number", label: "Nomor", type: "text", required: true, hint: "cth: Permenkes No. 13 Tahun 2025" },
        { key: "title", label: "Judul Lengkap", type: "text", required: true, colSpan: true },
        { key: "year", label: "Tahun", type: "number", required: true },
        { key: "category", label: "Kategori", type: "select", required: true, options: [
          { value: "undang_undang", label: "Undang-Undang" },
          { value: "peraturan_pemerintah", label: "Peraturan Pemerintah" },
          { value: "permenkes", label: "Permenkes" },
          { value: "kmk", label: "KMK" },
          { value: "lainnya", label: "Lainnya" },
        ] },
        { key: "status", label: "Status", type: "select", required: true, options: [
          { value: "berlaku", label: "Berlaku" },
          { value: "dicabut_sebagian", label: "Dicabut Sebagian" },
          { value: "tidak_berlaku", label: "Tidak Berlaku" },
          { value: "perlu_verifikasi", label: "Perlu Verifikasi" },
        ] },
        { key: "summary", label: "Ringkasan", type: "textarea" },
        { key: "relevance", label: "Relevansi (kutipan pasal terverifikasi)", type: "textarea" },
        { key: "source_url", label: "URL Sumber Resmi", type: "text", colSpan: true, hint: "JDIH Kemenkes / JDIH BPK / peraturan.go.id" },
        { key: "official_source", label: "Nama Sumber Resmi", type: "text" },
        { key: "notes", label: "Catatan Verifikasi", type: "textarea" },
        { key: "is_featured", label: "Tampilkan di Landing", type: "checkbox" },
      ]}
      defaults={{ status: "berlaku", is_featured: true }}
    />
  );
}
