"use client";
/**
 * Dashboard Superadmin — dioptimalkan:
 * - Statistik dihitung di DATABASE via RPC superadmin_overview() (1 request kecil),
 *   bukan mengunduh seluruh tabel profiles + 1000 pengajuan lalu dihitung di browser.
 * - Chart recharts dimuat dinamis (lazy) agar tampilan utama muncul lebih dulu.
 */
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Users, Building2, FileText, ShieldCheck, Clock } from "lucide-react";
import { PageHeader, StatCard, Skeleton } from "@/components/ui";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL } from "@/lib/constants";
import { fetchSuperadminOverview, type SuperadminOverview } from "@/lib/queries";

// recharts (~440 KB) hanya diunduh saat chart benar-benar dirender.
const StatusPieChart = dynamic(() => import("./DashboardCharts").then((m) => m.StatusPieChart), { ssr: false, loading: () => <ChartSkeleton /> });
const FacilityTopChart = dynamic(() => import("./DashboardCharts").then((m) => m.FacilityTopChart), { ssr: false, loading: () => <ChartSkeleton /> });
const ProfessionBarChart = dynamic(() => import("./DashboardCharts").then((m) => m.ProfessionBarChart), { ssr: false, loading: () => <ChartSkeleton /> });

function ChartSkeleton() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <Skeleton className="h-4 w-52" />
      <Skeleton className="mt-4 h-72 w-full" />
    </div>
  );
}

const sum = (c: Record<string, number>, keys: string[]) => keys.reduce((a, k) => a + (c[k] ?? 0), 0);

export default function SuperadminDashboard() {
  const [overview, setOverview] = useState<SuperadminOverview | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!envConfigured) { setOverview({ status_counts: {}, profiles_total: 0, facilities_total: 0, facility_top: [], profession_counts: [] }); return; }
    const sb = getSupabase();
    if (!sb) return;
    fetchSuperadminOverview(sb)
      .then(setOverview)
      .catch(() => setLoadError(true));
  }, []);

  const stats = useMemo(() => {
    const c = overview?.status_counts ?? {};
    return {
      total: Object.values(c).reduce((a, b) => a + b, 0),
      verifikasi: sum(c, ["diajukan", "menunggu_verifikasi", "dalam_pemeriksaan"]),
      perbaikan: c["perlu_perbaikan"] ?? 0,
      penilaian: sum(c, ["menunggu_penilaian", "dalam_penilaian", "menunggu_rekomendasi"]),
      persetujuan: c["menunggu_persetujuan"] ?? 0,
      // selaras dengan ReportsView: rekredensial dihitung bagian selesai
      selesai: sum(c, ["disetujui", "selesai", "rekredensial"]),
      ditolak: c["ditolak"] ?? 0,
    };
  }, [overview]);

  const statusData = useMemo(() => Object.entries(overview?.status_counts ?? {}).map(([k, v]) => ({
    name: APPLICATION_STATUS_LABEL[k as keyof typeof APPLICATION_STATUS_LABEL] ?? k, value: v,
  })), [overview]);

  const ready = overview !== null;

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard Superadmin" subtitle="Statistik keseluruhan sistem kredensial Kabupaten Kutai Kartanegara" />

      {/* Kartu statistik langsung tampil; angka terisi saat agregat database siap */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Pengajuan Total" value={ready ? stats.total : "…"} icon={<FileText className="h-5 w-5" />} tone="teal" />
        <StatCard label="Menunggu Verifikasi" value={ready ? stats.verifikasi : "…"} icon={<Clock className="h-5 w-5" />} tone="gold" />
        <StatCard label="Dalam Penilaian" value={ready ? stats.penilaian : "…"} tone="violet" />
        <StatCard label="Disetujui / Selesai" value={ready ? stats.selesai : "…"} icon={<ShieldCheck className="h-5 w-5" />} tone="emerald" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Perlu Perbaikan" value={ready ? stats.perbaikan : "…"} tone="rose" />
        <StatCard label="Menunggu Persetujuan" value={ready ? stats.persetujuan : "…"} tone="navy" />
        <StatCard label="Fasilitas Kesehatan" value={ready ? overview!.facilities_total : "…"} icon={<Building2 className="h-5 w-5" />} tone="teal" />
        <StatCard label="Akun Terdaftar" value={ready ? overview!.profiles_total : "…"} icon={<Users className="h-5 w-5" />} tone="navy" />
      </div>

      {loadError && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          Gagal memuat statistik. Pastikan migration 009_performance_optimization.sql sudah dijalankan pada Supabase, lalu muat ulang.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {!ready ? <><ChartSkeleton /><ChartSkeleton /></> : (
          <>
            <StatusPieChart data={statusData} />
            <FacilityTopChart data={overview!.facility_top} />
            <ProfessionBarChart data={overview!.profession_counts} />
          </>
        )}
      </div>
    </div>
  );
}
