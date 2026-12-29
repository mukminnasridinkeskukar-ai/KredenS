"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  FileText, CalendarDays, AlertTriangle, BellRing, ShieldCheck, Clock, ArrowRight,
  ClipboardList, FileSignature,
} from "lucide-react";
import { PageHeader, Card, StatCard, Badge, Button, EmptyState, Skeleton, StatSkeletonGrid } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { fetchApplications, APP_SELECT_LIGHT, ACTIVE_STATUSES } from "@/lib/queries";
import type { CredentialingApplication, Notification, Schedule } from "@/lib/types";
import { fmtDate, fmtDateTime } from "@/lib/utils";

export default function AsesiDashboard() {
  const { user } = useAuth();
  const [apps, setApps] = useState<CredentialingApplication[] | null>(null);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [notifs, setNotifs] = useState<Notification[]>([]);

  useEffect(() => {
    if (!user || !envConfigured) return;
    const sb = getSupabase()!;
    fetchApplications(sb, { applicantId: user.id, select: APP_SELECT_LIGHT }).then(setApps).catch(() => setApps([]));
    sb.from("schedules").select("id, title, start_time, location, description, status, audience").in("audience", ["publik", "asesi"]).neq("status", "dibatalkan")
      .order("start_time").limit(5).then(({ data }) => { if (data) setSchedules(data as Schedule[]); });
    sb.from("notifications").select("id, title, body, created_at, is_read").eq("user_id", user.id).order("created_at", { ascending: false }).limit(5)
      .then(({ data }) => { if (data) setNotifs(data as Notification[]); });
  }, [user]);

  const statsReady = apps !== null;

  const active = (apps ?? []).filter((a) => ACTIVE_STATUSES.includes(a.status));
  const approved = (apps ?? []).find((a) => ["disetujui", "selesai"].includes(a.status));
  const needFix = (apps ?? []).find((a) => a.status === "perlu_perbaikan");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Asesi"
        subtitle="Ringkasan status pengajuan, jadwal, dan kewenangan klinis Anda"
        actions={
          <Link href="/asesi/pengajuan/baru">
            <Button><FileText className="h-4 w-4" /> Buat Pengajuan</Button>
          </Link>
        }
      />

      {!statsReady ? <StatSkeletonGrid count={4} /> : (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Status Pengajuan" value={apps[0] ? APPLICATION_STATUS_LABEL[apps[0].status] : "Belum ada"} tone="teal"
          icon={<FileText className="h-5 w-5" />} sub={apps[0]?.application_number} />
        <StatCard label="Sedang Diproses" value={active.length} tone="gold" icon={<Clock className="h-5 w-5" />} sub="pengajuan aktif" />
        <StatCard label="Perlu Perbaikan" value={needFix ? 1 : 0} tone="rose" icon={<AlertTriangle className="h-5 w-5" />} sub={needFix ? "lengkapi dokumen" : "tidak ada"} />
        <StatCard label="Kewenangan Klinis" value={approved ? "Aktif" : "-"} tone="emerald" icon={<ShieldCheck className="h-5 w-5" />} sub={approved ? `SK ${fmtDate(approved.decided_at)}` : "belum ditetapkan"} />
      </div>
      )}

      {needFix && (
        <div className="rounded-xl border border-orange-200 bg-orange-50 p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-orange-800">
            <AlertTriangle className="h-4 w-4" /> Pengajuan {needFix.application_number} perlu perbaikan
          </p>
          <p className="mt-1 text-xs text-orange-700">{needFix.revision_request ?? "Segera lengkapi dokumen yang diminta."}</p>
          <Link href={`/asesi/pengajuan/detail?id=${needFix.id}`}>
            <Button size="sm" variant="outline" className="mt-2.5">Lihat Detail & Lengkapi <ArrowRight className="h-3.5 w-3.5" /></Button>
          </Link>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-3 flex items-center gap-2 font-bold text-[#0F2E4C]"><ClipboardList className="h-4 w-4 text-teal-700" /> Riwayat & Tahapan Proses</h3>
          {apps === null ? (
            <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
          ) : apps.length === 0 ? (
            <EmptyState title="Belum ada pengajuan" message="Buat pengajuan kredensial pertama Anda melalui menu Pengajuan Kredensial."
              action={<Link href="/asesi/pengajuan/baru"><Button size="sm">Buat Pengajuan</Button></Link>} />
          ) : (
            <div className="space-y-2">
              {apps.slice(0, 5).map((a) => (
                <Link key={a.id} href={`/asesi/pengajuan/detail?id=${a.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 transition hover:border-teal-500">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#0F2E4C]">{a.application_number}</p>
                    <p className="text-xs text-slate-500">{APPLICATION_TYPE_LABEL[a.type]} • {a.professions?.name ?? "-"} • {fmtDate(a.created_at)}</p>
                  </div>
                  <Badge tone={APPLICATION_STATUS_TONE[a.status]}>{APPLICATION_STATUS_LABEL[a.status]}</Badge>
                </Link>
              ))}
              <Link href="/asesi/pengajuan" className="block pt-1 text-xs font-semibold text-teal-700 hover:underline">
                Lihat semua pengajuan →
              </Link>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="mb-3 flex items-center gap-2 font-bold text-[#0F2E4C]"><CalendarDays className="h-4 w-4 text-teal-700" /> Jadwal Terdekat</h3>
          {schedules.length === 0 ? (
            <EmptyState title="Belum ada jadwal" message="Jadwal kredensial akan tampil di sini." />
          ) : (
            <div className="space-y-2.5">
              {schedules.map((s) => (
                <div key={s.id} className="rounded-xl border border-slate-200 p-3.5">
                  <p className="text-sm font-bold text-[#0F2E4C]">{s.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{fmtDateTime(s.start_time)}{s.location ? ` • ${s.location}` : ""}</p>
                  {s.description && <p className="mt-1 text-xs text-slate-600">{s.description}</p>}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <h3 className="mb-3 flex items-center gap-2 font-bold text-[#0F2E4C]"><BellRing className="h-4 w-4 text-teal-700" /> Notifikasi Terbaru</h3>
        {notifs.length === 0 ? (
          <p className="text-xs text-slate-400">Belum ada notifikasi.</p>
        ) : (
          <div className="space-y-2">
            {notifs.map((n) => (
              <div key={n.id} className="flex items-start justify-between gap-3 rounded-lg bg-slate-50 p-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0F2E4C]">{n.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{n.body}</p>
                </div>
                <span className="shrink-0 text-[10px] text-slate-400">{fmtDateTime(n.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
