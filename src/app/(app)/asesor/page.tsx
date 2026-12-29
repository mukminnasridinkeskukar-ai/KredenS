"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, Clock, FileText, CheckCircle2 } from "lucide-react";
import { PageHeader, StatCard, Card, Badge, Button, Spinner, EmptyState } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { APP_SELECT_LIGHT } from "@/lib/queries";
import type { AssessorAssignment, CredentialingApplication } from "@/lib/types";
import { fmtDate, fmtDateTime } from "@/lib/utils";

export default function AsesorDashboard() {
  const { user } = useAuth();
  const [assignments, setAssignments] = useState<AssessorAssignment[] | null>(null);
  const [apps, setApps] = useState<Record<string, CredentialingApplication>>({});

  useEffect(() => {
    if (!user || !envConfigured) { setAssignments([]); return; }
    const sb = getSupabase()!;
    // Satu request: penugasan + pengajuan ter-embed (menggantikan 2 request berturut)
    sb.from("assessor_assignments")
      .select(`*, application:credentialing_applications(${APP_SELECT_LIGHT})`)
      .eq("assessor_id", user.id).eq("is_active", true)
      .order("assigned_at", { ascending: false })
      .then(({ data }) => {
        const rows = (data as (AssessorAssignment & { application?: CredentialingApplication })[]) ?? [];
        setAssignments(rows);
        const map: Record<string, CredentialingApplication> = {};
        for (const r of rows) if (r.application) map[r.application_id] = r.application;
        setApps(map);
      });
  }, [user]);

  if (assignments === null) return <Spinner label="Memuat dashboard asesor..." />;

  const pending = assignments.filter((a) => {
    const st = apps[a.application_id]?.status;
    return st && ["terverifikasi", "menunggu_penilaian", "dalam_penilaian"].includes(st);
  });
  const sent = assignments.filter((a) => ["menunggu_rekomendasi", "menunggu_persetujuan", "disetujui", "selesai"].includes(apps[a.application_id]?.status ?? ""));

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard Asesor" subtitle="Penugasan penilaian kompetensi dan rekomendasi kewenangan klinis" />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Penugasan Aktif" value={assignments.length} icon={<ClipboardList className="h-5 w-5" />} tone="teal" />
        <StatCard label="Menunggu Penilaian" value={pending.length} icon={<Clock className="h-5 w-5" />} tone="gold" />
        <StatCard label="Sudah Dinilai" value={sent.length} icon={<CheckCircle2 className="h-5 w-5" />} tone="emerald" />
      </div>

      <Card className="p-5">
        <h3 className="mb-3 font-bold text-[#0F2E4C]">Penugasan Terbaru</h3>
        {assignments.length === 0 ? (
          <EmptyState title="Belum ada penugasan" message="Asesi yang ditugaskan kepada Anda akan tampil di sini setelah Operator melakukan penugasan." />
        ) : (
          <div className="space-y-2.5">
            {assignments.slice(0, 6).map((a) => {
              const app = apps[a.application_id];
              return (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0F2E4C]">{app?.application_number ?? "-"} — {app?.profiles?.full_name ?? "-"}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {app ? APPLICATION_TYPE_LABEL[app.type] : ""} • {app?.professions?.name ?? "-"} • {a.due_date ? `Batas: ${fmtDate(a.due_date)}` : "Tanpa batas waktu"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {app && <Badge tone={APPLICATION_STATUS_TONE[app.status]}>{APPLICATION_STATUS_LABEL[app.status]}</Badge>}
                    <Link href={`/asesor/penugasan/nilai?assignment=${a.id}`}>
                      <Button size="sm">Buka Penilaian</Button>
                    </Link>
                  </div>
                </div>
              );
            })}
            <Link href="/asesor/penugasan" className="block pt-1 text-xs font-semibold text-teal-700 hover:underline">Lihat semua penugasan →</Link>
          </div>
        )}
      </Card>
    </div>
  );
}
