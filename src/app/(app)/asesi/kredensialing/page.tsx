"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Stethoscope, ClipboardList, Info } from "lucide-react";
import { PageHeader, Card, Badge, Spinner, EmptyState, Button } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL, EVALUATION_STATUS_LABEL } from "@/lib/constants";
import { fetchApplications } from "@/lib/queries";
import type { AssessmentInstrument, AssessorEvaluation, CredentialingApplication, Schedule } from "@/lib/types";
import { fmtDate, fmtDateTime } from "@/lib/utils";

function Kredensialing() {
  const { user } = useAuth();
  const [apps, setApps] = useState<CredentialingApplication[] | null>(null);
  const [evals, setEvals] = useState<AssessorEvaluation[]>([]);
  const [instruments, setInstruments] = useState<AssessmentInstrument[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);

  useEffect(() => {
    if (!user || !envConfigured) return;
    const sb = getSupabase()!;
    fetchApplications(sb, { applicantId: user.id }).then(async (list) => {
      setApps(list);
      const ids = list.map((a) => a.id);
      if (ids.length) {
        const { data } = await sb.from("assessor_evaluations").select("*, assessment_instruments(*)")
          .in("application_id", ids).order("updated_at", { ascending: false });
        setEvals((data as AssessorEvaluation[]) ?? []);
      }
    });
    sb.from("assessment_instruments").select("*").eq("is_active", true).order("name")
      .then(({ data }) => setInstruments((data as AssessmentInstrument[]) ?? []));
    sb.from("schedules").select("*").in("audience", ["publik", "asesi"]).neq("status", "dibatalkan")
      .order("start_time").limit(6).then(({ data }) => setSchedules((data as Schedule[]) ?? []));
  }, [user]);

  if (apps === null) return <Spinner label="Memuat proses kredensialing..." />;

  return (
    <div className="space-y-5">
      <PageHeader title="Kredensialing" subtitle="Informasi proses kredensialing, instrumen penilaian, jadwal, status penilaian, catatan dan hasil sesuai tahapan yang disahkan" />

      <div className="rounded-xl border border-teal-700/20 bg-teal-50/60 p-4 text-xs leading-relaxed text-slate-600">
        <b className="flex items-center gap-1.5 text-teal-800"><Info className="h-3.5 w-3.5" /> Cara kerja penilaian:</b>
        Asesor (anggota Tim Ad hoc Kredensial Dinkes — Permenkes 13/2025 Ps.178) menilai pengajuan Anda
        menggunakan instrumen berbasis aspek Pasal 180 ayat (5): kualifikasi pendidikan, STR &amp; SIP,
        kesehatan fisik &amp; mental, riwayat malpraktik, riwayat pelanggaran etik/disiplin, dan riwayat pekerjaan
        (plus SKP untuk rekredensial). Hasil, catatan, dan rekomendasi hanya ditampilkan pada tahapan yang telah disahkan.
      </div>

      {apps.length === 0 ? (
        <EmptyState title="Belum ada pengajuan" message="Buat pengajuan kredensial terlebih dahulu untuk melihat proses kredensialing." />
      ) : (
        apps.map((a) => (
          <Card key={a.id} className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold text-[#0F2E4C]">{a.application_number} — {APPLICATION_TYPE_LABEL[a.type]}</p>
                <p className="text-xs text-slate-500">{a.professions?.name ?? "-"}</p>
              </div>
              <Badge tone={APPLICATION_STATUS_TONE[a.status]}>{APPLICATION_STATUS_LABEL[a.status]}</Badge>
            </div>

            {evals.filter((e) => e.application_id === a.id).length > 0 ? (
              <div className="mt-4 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400">Status Penilaian Asesor</h4>
                {evals.filter((e) => e.application_id === a.id).map((e) => (
                  <div key={e.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs">
                    <div>
                      <p className="font-bold text-[#0F2E4C]">{e.assessment_instruments?.name ?? "Instrumen Penilaian"}</p>
                      <p className="mt-0.5 text-slate-500">Diperbarui: {fmtDateTime(e.updated_at)}</p>
                    </div>
                    <div className="text-right">
                      <Badge tone={e.status === "dikirim" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : e.status === "dikoreksi" ? "bg-orange-50 text-orange-700 border-orange-200" : "bg-slate-100 text-slate-600 border-slate-200"}>
                        {EVALUATION_STATUS_LABEL[e.status]}
                      </Badge>
                      {e.status === "dikirim" && e.total_score !== null && (
                        <p className="mt-1 font-bold text-[#0F2E4C]">Skor: {e.total_score}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-400">Belum ada penilaian yang dimulai untuk pengajuan ini.</p>
            )}

            {schedules.length > 0 && (
              <div className="mt-4">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400">Jadwal Terkait</h4>
                <div className="mt-2 space-y-1.5">
                  {schedules.slice(0, 3).map((s) => (
                    <p key={s.id} className="text-xs text-slate-600">• {s.title} — {fmtDateTime(s.start_time)}{s.location ? ` • ${s.location}` : ""}</p>
                  ))}
                </div>
              </div>
            )}
          </Card>
        ))
      )}

      <Card className="p-5">
        <h3 className="mb-3 flex items-center gap-2 font-bold text-[#0F2E4C]"><ClipboardList className="h-4 w-4 text-teal-700" /> Instrumen Penilaian yang Relevan</h3>
        <div className="space-y-3">
          {instruments.map((ins) => (
            <details key={ins.id} className="rounded-xl border border-slate-200 p-4">
              <summary className="cursor-pointer text-sm font-bold text-[#0F2E4C]">
                <Stethoscope className="mr-1.5 inline h-4 w-4 text-teal-700" />{ins.name}
              </summary>
              {ins.description && <p className="mt-2 text-xs text-slate-500">{ins.description}</p>}
              <div className="mt-3 space-y-3">
                {(ins.components ?? []).map((c) => (
                  <div key={c.key}>
                    <p className="text-xs font-bold text-teal-700">{c.title}</p>
                    <ul className="mt-1 space-y-1">
                      {c.items.map((it) => (
                        <li key={it.key} className="flex justify-between text-xs text-slate-600">
                          <span>• {it.name}</span>
                          <span className="font-semibold text-slate-400">maks {it.max_score}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          ))}
        </div>
      </Card>
    </div>
  );
}

export default function AsesiKredensialingPage() {
  return (
    <Suspense fallback={<Spinner label="Memuat..." />}>
      <Kredensialing />
    </Suspense>
  );
}
