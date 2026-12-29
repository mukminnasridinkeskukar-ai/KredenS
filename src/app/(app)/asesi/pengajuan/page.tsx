"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { FileText, Plus, ArrowRight } from "lucide-react";
import { PageHeader, Card, Badge, Button, Spinner, EmptyState, StatCard } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { fetchApplications, APP_SELECT_LIGHT } from "@/lib/queries";
import type { CredentialingApplication } from "@/lib/types";
import { fmtDate } from "@/lib/utils";

export default function AsesiPengajuanPage() {
  const { user } = useAuth();
  const [apps, setApps] = useState<CredentialingApplication[] | null>(null);

  useEffect(() => {
    if (!user || !envConfigured) { setApps([]); return; }
    fetchApplications(getSupabase()!, { applicantId: user.id, select: APP_SELECT_LIGHT }).then(setApps).catch(() => setApps([]));
  }, [user]);

  if (apps === null) return <Spinner label="Memuat pengajuan..." />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pengajuan Kredensial"
        subtitle="Buat, pantau, dan lengkapi pengajuan kredensial Anda"
        actions={
          <Link href="/asesi/pengajuan/baru">
            <Button><Plus className="h-4 w-4" /> Pengajuan Baru</Button>
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Pengajuan" value={apps.length} icon={<FileText className="h-5 w-5" />} tone="teal" />
        <StatCard label="Perlu Perbaikan" value={apps.filter((a) => a.status === "perlu_perbaikan").length} tone="rose" />
        <StatCard label="Disetujui / Selesai" value={apps.filter((a) => ["disetujui", "selesai"].includes(a.status)).length} tone="emerald" />
      </div>

      {apps.length === 0 ? (
        <EmptyState title="Belum ada pengajuan"
          message="Klik Pengajuan Baru untuk membuat pengajuan kredensial awal, rekredensial, atau penambahan kewenangan klinis."
          action={<Link href="/asesi/pengajuan/baru"><Button size="sm"><Plus className="h-3.5 w-3.5" /> Buat Pengajuan</Button></Link>} />
      ) : (
        <div className="space-y-3">
          {apps.map((a) => (
            <Link key={a.id} href={`/asesi/pengajuan/detail?id=${a.id}`} className="block">
              <Card className="p-4 transition hover:border-teal-500">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-bold text-[#0F2E4C]">
                      <FileText className="h-4 w-4 text-teal-700" /> {a.application_number}
                      <ArrowRight className="h-3.5 w-3.5 text-slate-300" />
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {APPLICATION_TYPE_LABEL[a.type]} • {a.professions?.name ?? "-"} • {a.facilities?.name ?? "-"} • Diajukan: {a.submitted_at ? fmtDate(a.submitted_at) : "belum"}
                    </p>
                  </div>
                  <Badge tone={APPLICATION_STATUS_TONE[a.status]}>{APPLICATION_STATUS_LABEL[a.status]}</Badge>
                </div>
                {a.revision_request && a.status === "perlu_perbaikan" && (
                  <p className="mt-2.5 rounded-lg bg-orange-50 border border-orange-200 p-2 text-xs text-orange-800">
                    <b>Catatan perbaikan:</b> {a.revision_request}
                  </p>
                )}
                {a.rejection_reason && a.status === "ditolak" && (
                  <p className="mt-2.5 rounded-lg bg-rose-50 border border-rose-200 p-2 text-xs text-rose-800">
                    <b>Alasan penolakan:</b> {a.rejection_reason}
                  </p>
                )}
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
