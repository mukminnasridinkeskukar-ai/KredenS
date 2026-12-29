"use client";
/**
 * Dashboard Operator — dioptimalkan:
 * - Statistik via RPC app_status_counts() (1 request kecil, agregat di database,
 *   hasil tetap mengikuti RLS), bukan mengunduh SEMUA pengajuan.
 * - Daftar tampil hanya 8 baris teratas dengan select ringan (kolom yang dirender).
 */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FileText, Clock, AlertTriangle, CheckCircle2, ArrowRight } from "lucide-react";
import { PageHeader, StatCard, Card, Badge, Button, EmptyState, Skeleton, StatSkeletonGrid } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { fetchApplications, fetchStatusCounts, settingNumber, APP_SELECT_LIGHT } from "@/lib/queries";
import type { CredentialingApplication } from "@/lib/types";
import { fmtDate } from "@/lib/utils";

export default function OperatorDashboard() {
  const { user } = useAuth();
  const [apps, setApps] = useState<CredentialingApplication[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [teamCounts, setTeamCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!user || !envConfigured) { setApps([]); setCounts({}); return; }
    const sb = getSupabase()!;
    // Pengajuan yang ditangani operator ini (RLS hanya menampilkan yang relevan)
    fetchApplications(sb, { select: APP_SELECT_LIGHT, limit: 8 })
      .then(setApps)
      .catch(() => setApps([]));
    fetchStatusCounts(sb).then(setCounts).catch(() => setCounts({}));
    // Status penugasan tim asesor utk baris daftar (1 request kecil)
    sb.rpc("assessor_team_counts").then(({ data }) => setTeamCounts((data as Record<string, number>) ?? {}));
  }, [user]);

  const stats = useMemo(() => {
    const c = counts ?? {};
    const sum = (...keys: string[]) => keys.reduce((a, k) => a + (c[k] ?? 0), 0);
    return {
      total: Object.values(c).reduce((a, b) => a + b, 0),
      masuk: c["diajukan"] ?? 0,
      verifikasi: sum("menunggu_verifikasi", "dalam_pemeriksaan"),
      perbaikan: c["perlu_perbaikan"] ?? 0,
      penilaian: sum("menunggu_penilaian", "dalam_penilaian", "menunggu_rekomendasi"),
      selesai: sum("disetujui", "selesai"),
    };
  }, [counts]);

  const ready = apps !== null && counts !== null;

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard Operator" subtitle="Pemeriksaan administrasi, penugasan, dan pemantauan proses kredensial" />

      {!ready ? <StatSkeletonGrid count={6} /> : (
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <StatCard label="Total Ditangani" value={stats.total} icon={<FileText className="h-5 w-5" />} tone="teal" />
          <StatCard label="Baru Masuk" value={stats.masuk} tone="navy" />
          <StatCard label="Verifikasi" value={stats.verifikasi} tone="gold" icon={<Clock className="h-5 w-5" />} />
          <StatCard label="Perlu Perbaikan" value={stats.perbaikan} tone="rose" icon={<AlertTriangle className="h-5 w-5" />} />
          <StatCard label="Dalam Penilaian" value={stats.penilaian} tone="violet" />
          <StatCard label="Disetujui/Selesai" value={stats.selesai} tone="emerald" icon={<CheckCircle2 className="h-5 w-5" />} />
        </div>
      )}

      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-bold text-[#0F2E4C]">Pengajuan yang Ditangani</h3>
          <Link href="/operator/pengajuan"><Button size="sm" variant="outline">Kelola pengajuan saya <ArrowRight className="h-3.5 w-3.5" /></Button></Link>
        </div>
        <p className="mb-3 text-[11px] text-slate-400">
          Konsep final: <b>1 Asesi dinilai oleh tepat 3 Asesor</b> — penugasan dikelola Operator Dinkes & Superadmin
          melalui menu Penugasan Asesor. Anda memantau seluruh pengajuan di bawah.
        </p>
        {apps === null ? (
          <div className="space-y-2.5">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
        ) : apps.length === 0 ? (
          <EmptyState title="Belum ada pengajuan ditugaskan" message="Anda akan menerima notifikasi ketika ditugaskan menangani pengajuan Asesi." />
        ) : (
          <div className="space-y-2.5">
            {apps.map((a) => (
              <Link key={a.id} href={`/operator/pengajuan/detail?id=${a.id}`} className="block">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 transition hover:border-teal-500">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0F2E4C]">{a.application_number} — {a.profiles?.full_name ?? "-"}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {APPLICATION_TYPE_LABEL[a.type]} • {a.professions?.name ?? "-"} • {a.facilities?.name ?? "-"} • {a.submitted_at ? fmtDate(a.submitted_at) : "draft"}
                    </p>
                    <p className="mt-1 text-[11px]">
                      <span className={(teamCounts[a.id] ?? 0) >= 3 ? "font-semibold text-emerald-700" : "font-semibold text-amber-700"}>
                        {(teamCounts[a.id] ?? 0) >= 3 ? "Penugasan Lengkap" : `Belum Lengkap Penugasan Asesor (${teamCounts[a.id] ?? 0}/3)`}
                      </span>
                    </p>
                  </div>
                  <Badge tone={APPLICATION_STATUS_TONE[a.status]}>{APPLICATION_STATUS_LABEL[a.status]}</Badge>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
