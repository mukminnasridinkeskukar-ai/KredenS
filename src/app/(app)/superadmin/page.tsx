"use client";
import { useEffect, useMemo, useState } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from "recharts";
import { Users, Building2, FileText, ShieldCheck, ClipboardList, Clock } from "lucide-react";
import { PageHeader, StatCard, Card, Spinner } from "@/components/ui";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL } from "@/lib/constants";
import { APP_SELECT } from "@/lib/queries";
import type { CredentialingApplication, Facility, Profile } from "@/lib/types";

const COLORS = ["#0E7490", "#0B3B5C", "#C9A227", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#06B6D4", "#64748B", "#EC4899"];

export default function SuperadminDashboard() {
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [apps, setApps] = useState<CredentialingApplication[]>([]);

  useEffect(() => {
    if (!envConfigured) { setProfiles([]); return; }
    const sb = getSupabase()!;
    sb.from("profiles").select("id, facility_id, profession_id").then(({ data }) => setProfiles((data as Profile[]) ?? []));
    sb.from("facilities").select("*").order("name").then(({ data }) => setFacilities((data as Facility[]) ?? []));
    sb.from("credentialing_applications").select(APP_SELECT).order("updated_at", { ascending: false }).limit(1000)
      .then(({ data }) => setApps((data as CredentialingApplication[]) ?? []));
  }, []);

  const stats = useMemo(() => {
    const a = apps;
    return {
      total: a.length,
      verifikasi: a.filter((x) => ["diajukan", "menunggu_verifikasi", "dalam_pemeriksaan"].includes(x.status)).length,
      perbaikan: a.filter((x) => x.status === "perlu_perbaikan").length,
      penilaian: a.filter((x) => ["menunggu_penilaian", "dalam_penilaian", "menunggu_rekomendasi"].includes(x.status)).length,
      persetujuan: a.filter((x) => x.status === "menunggu_persetujuan").length,
      // selaras dengan ReportsView: rekredensial dihitung bagian selesai
      selesai: a.filter((x) => ["disetujui", "selesai", "rekredensial"].includes(x.status)).length,
      ditolak: a.filter((x) => x.status === "ditolak").length,
    };
  }, [apps]);

  const statusData = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of apps) map[a.status] = (map[a.status] ?? 0) + 1;
    return Object.entries(map).map(([k, v]) => ({ name: APPLICATION_STATUS_LABEL[k as keyof typeof APPLICATION_STATUS_LABEL] ?? k, value: v }));
  }, [apps]);

  const facilityData = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of apps) {
      const k = a.facilities?.name ?? "Lainnya";
      map[k] = (map[k] ?? 0) + 1;
    }
    return Object.entries(map).sort((x, y) => y[1] - x[1]).slice(0, 10).map(([name, value]) => ({ name: name.replace("Puskesmas ", ""), value }));
  }, [apps]);

  const professionData = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of apps) {
      const k = a.professions?.name ?? "Lainnya";
      map[k] = (map[k] ?? 0) + 1;
    }
    return Object.entries(map).sort((x, y) => y[1] - x[1]).map(([name, value]) => ({ name, value }));
  }, [apps]);

  if (profiles === null) return <Spinner label="Memuat statistik keseluruhan..." />;

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard Superadmin" subtitle="Statistik keseluruhan sistem kredensial Kabupaten Kutai Kartanegara" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Pengajuan Total" value={stats.total} icon={<FileText className="h-5 w-5" />} tone="teal" />
        <StatCard label="Menunggu Verifikasi" value={stats.verifikasi} icon={<Clock className="h-5 w-5" />} tone="gold" />
        <StatCard label="Dalam Penilaian" value={stats.penilaian} tone="violet" />
        <StatCard label="Disetujui / Selesai" value={stats.selesai} icon={<ShieldCheck className="h-5 w-5" />} tone="emerald" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Perlu Perbaikan" value={stats.perbaikan} tone="rose" />
        <StatCard label="Menunggu Persetujuan" value={stats.persetujuan} tone="navy" />
        <StatCard label="Fasilitas Kesehatan" value={facilities.length} icon={<Building2 className="h-5 w-5" />} tone="teal" />
        <StatCard label="Akun Terdaftar" value={profiles.length} icon={<Users className="h-5 w-5" />} tone="navy" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-4 font-bold text-[#0F2E4C]">Distribusi Status Pengajuan</h3>
          {statusData.length === 0 ? <p className="text-xs text-slate-400">Belum ada data pengajuan.</p> : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={95} paddingAngle={2}>
                    {statusData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
        <Card className="p-5">
          <h3 className="mb-4 font-bold text-[#0F2E4C]">10 Fasilitas Teratas (Pengajuan)</h3>
          {facilityData.length === 0 ? <p className="text-xs text-slate-400">Belum ada data.</p> : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={facilityData} layout="vertical" margin={{ left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#0E7490" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
        <Card className="p-5 lg:col-span-2">
          <h3 className="mb-4 font-bold text-[#0F2E4C]">Distribusi per Profesi</h3>
          {professionData.length === 0 ? <p className="text-xs text-slate-400">Belum ada data.</p> : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={professionData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-18} textAnchor="end" height={60} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#C9A227" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
