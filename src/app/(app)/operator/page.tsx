"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FileText, Clock, AlertTriangle, CheckCircle2, ArrowRight } from "lucide-react";
import { PageHeader, StatCard, Card, Badge, Button, Spinner, EmptyState } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { fetchApplications, settingNumber } from "@/lib/queries";
import type { CredentialingApplication } from "@/lib/types";
import { fmtDate } from "@/lib/utils";

export default function OperatorDashboard() {
  const { user } = useAuth();
  const [apps, setApps] = useState<CredentialingApplication[] | null>(null);
  const [teamSize, setTeamSize] = useState(3);

  useEffect(() => {
    if (!user || !envConfigured) { setApps([]); return; }
    const sb = getSupabase()!;
    // Pengajuan yang ditangani operator ini (RLS hanya menampilkan yang relevan)
    fetchApplications(sb, {}).then(setApps).catch(() => setApps([]));
    settingNumber(sb, "operator_team_size", 3).then(setTeamSize);
  }, [user]);

  const stats = useMemo(() => {
    const a = apps ?? [];
    return {
      total: a.length,
      masuk: a.filter((x) => x.status === "diajukan").length,
      verifikasi: a.filter((x) => ["menunggu_verifikasi", "dalam_pemeriksaan"].includes(x.status)).length,
      perbaikan: a.filter((x) => x.status === "perlu_perbaikan").length,
      penilaian: a.filter((x) => ["menunggu_penilaian", "dalam_penilaian", "menunggu_rekomendasi"].includes(x.status)).length,
      selesai: a.filter((x) => ["disetujui", "selesai"].includes(x.status)).length,
    };
  }, [apps]);

  if (apps === null) return <Spinner label="Memuat dashboard operator..." />;

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard Operator" subtitle="Pemeriksaan administrasi, penugasan, dan pemantauan proses kredensial" />

      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard label="Total Ditangani" value={stats.total} icon={<FileText className="h-5 w-5" />} tone="teal" />
        <StatCard label="Baru Masuk" value={stats.masuk} tone="navy" />
        <StatCard label="Verifikasi" value={stats.verifikasi} tone="gold" icon={<Clock className="h-5 w-5" />} />
        <StatCard label="Perlu Perbaikan" value={stats.perbaikan} tone="rose" icon={<AlertTriangle className="h-5 w-5" />} />
        <StatCard label="Dalam Penilaian" value={stats.penilaian} tone="violet" />
        <StatCard label="Disetujui/Selesai" value={stats.selesai} tone="emerald" icon={<CheckCircle2 className="h-5 w-5" />} />
      </div>

      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-bold text-[#0F2E4C]">Pengajuan yang Ditangani</h3>
          <Link href="/operator/pengajuan"><Button size="sm" variant="outline">Kelola pengajuan saya <ArrowRight className="h-3.5 w-3.5" /></Button></Link>
        </div>
        <p className="mb-3 text-[11px] text-slate-400">
          Ketentuan: satu Asesi ditangani tepat {teamSize} Operator (dapat diatur Superadmin). Pengajuan di bawah hanya yang berada
          dalam kewenangan Anda.
        </p>
        {apps.length === 0 ? (
          <EmptyState title="Belum ada pengajuan ditugaskan" message="Anda akan menerima notifikasi ketika ditugaskan menangani pengajuan Asesi." />
        ) : (
          <div className="space-y-2.5">
            {apps.slice(0, 8).map((a) => (
              <Link key={a.id} href={`/operator/pengajuan/detail?id=${a.id}`} className="block">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 transition hover:border-teal-500">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0F2E4C]">{a.application_number} — {a.profiles?.full_name ?? "-"}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {APPLICATION_TYPE_LABEL[a.type]} • {a.professions?.name ?? "-"} • {a.facilities?.name ?? "-"} • {a.submitted_at ? fmtDate(a.submitted_at) : "draft"}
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
