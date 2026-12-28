"use client";
import { ReportsView } from "@/components/ReportsView";

export default function SuperadminLaporanPage() {
  return (
    <ReportsView
      title="Laporan Seluruh Fasilitas & Pengguna"
      subtitle="Laporan per fasilitas, per profesi, per periode, dan status kredensial — dengan filter dan export CSV"
    />
  );
}
