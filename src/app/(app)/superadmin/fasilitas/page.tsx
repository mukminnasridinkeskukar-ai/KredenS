"use client";
import { SimpleCrud } from "@/components/SimpleCrud";
import { Badge } from "@/components/ui";
import { facilityTypeLabel } from "@/lib/constants";
import type { Facility } from "@/lib/types";

export default function SuperadminFasilitasPage() {
  return (
    <SimpleCrud<Facility>
      title="Fasilitas Kesehatan"
      subtitle="Kelola Puskesmas (32 di 20 kecamatan), Rumah Sakit, klinik, apotek, tempat praktik mandiri, balai kesehatan, dan Dinas Kesehatan di Kabupaten Kutai Kartanegara"
      table="facilities"
      importKey="code"
      orderBy="name"
      searchKeys={["code", "name", "sub_district"]}
      labelFn={(r) => r.name}
      onDeleteMessage="Menghapus fasilitas akan melepas keterkaitan data pengguna. Lanjutkan?"
      columns={[
        { key: "code", header: "Kode", sortValue: (r) => r.code },
        { key: "name", header: "Nama Fasilitas", sortValue: (r) => r.name },
        { key: "type", header: "Jenis", render: (r) => <Badge tone="bg-sky-50 text-sky-700 border-sky-200">{facilityTypeLabel(r.type)}</Badge> },
        { key: "sub_district", header: "Kecamatan" },
        { key: "phone", header: "Telepon", render: (r) => r.phone ?? "-" },
        { key: "is_active", header: "Status", render: (r) => (
          <Badge tone={r.is_active ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-100 text-slate-600 border-slate-200"}>
            {r.is_active ? "Aktif" : "Nonaktif"}
          </Badge>
        ) },
      ]}
      fields={[
        { key: "code", label: "Kode", type: "text", required: true, hint: "cth: PKM-TGR" },
        { key: "name", label: "Nama Fasilitas", type: "text", required: true },
        { key: "type", label: "Jenis", type: "select", required: true, options: [
          { value: "puskesmas", label: "Puskesmas" },
          { value: "rumah_sakit", label: "Rumah Sakit" },
          { value: "klinik", label: "Klinik" },
          { value: "apotek", label: "Apotek" },
          { value: "praktik_mandiri", label: "Tempat Praktik Mandiri" },
          { value: "balai_kesehatan", label: "Balai Kesehatan / Platkes" },
          { value: "dinas_kesehatan", label: "Dinas Kesehatan" },
          { value: "lainnya", label: "Lainnya" },
        ] },
        { key: "sub_district", label: "Kecamatan", type: "text" },
        { key: "address", label: "Alamat", type: "text", colSpan: true },
        { key: "phone", label: "Telepon", type: "text" },
        { key: "notes", label: "Catatan", type: "textarea" },
        { key: "is_active", label: "Status Aktif", type: "checkbox" },
      ]}
      defaults={{ type: "puskesmas", is_active: true }}
      importable
      importFields={[
        { csv: "Kode", label: "Kode", key: "code", required: true },
        { csv: "Nama Fasilitas", label: "Nama Fasilitas", key: "name", required: true },
        { csv: "Jenis", label: "Jenis", key: "type" },
        { csv: "Kecamatan", label: "Kecamatan", key: "sub_district" },
        { csv: "Alamat", label: "Alamat", key: "address" },
        { csv: "Telepon", label: "Telepon", key: "phone" },
      ]}
      importSample={{ code: "PKM-XXX", name: "Puskesmas Contoh", type: "puskesmas", sub_district: "Kecamatan", address: "Alamat", phone: "0541-xxxx" }}
      // jenis pada CSV: puskesmas / rumah_sakit / klinik / apotek / praktik_mandiri / balai_kesehatan / dinas_kesehatan / lainnya
    />
  );
}
