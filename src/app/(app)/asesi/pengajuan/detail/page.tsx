"use client";
/**
 * Detail Pengajuan (Asesi) — alur berbasis DATA TERSTRUKTUR.
 * Tidak ada unggah dokumen persyaratan: seluruh isian dikelola pada wizard
 * (Pengajuan Baru / Perbaiki Data). Satu-satunya file: foto 4×6 cm (wizard).
 * Dokumen pada pengajuan LAMA (sebelum kebijakan ini) tetap tampil baca-saja
 * — data historis tidak dihapus.
 */
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Send, Eye, CheckCircle2, Circle, Users, ClipboardList, Ban, PencilLine, FileText,
} from "lucide-react";
import { PageHeader, Card, Badge, Button, useToast, Spinner, EmptyState } from "@/components/ui";
import { FormDataView } from "@/components/FormDataView";
import { openPrivateDocument } from "@/components/FileUpload";
import { useAuth } from "@/lib/auth";
import { getSupabase, dbErrorMessage, envConfigured } from "@/lib/supabase";
import { APP_SELECT } from "@/lib/queries";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL, DOC_STATUS_LABEL, DOC_STATUS_TONE } from "@/lib/constants";
import type { ApplicantDocument, AssessorAssignment, CredentialingApplication, OperatorAssignment } from "@/lib/types";
import { fmtDate, fmtDateTime } from "@/lib/utils";

const TIMELINE: { key: string; label: string }[] = [
  { key: "draft", label: "Draft" },
  { key: "diajukan", label: "Diajukan" },
  { key: "menunggu_verifikasi", label: "Verifikasi" },
  { key: "terverifikasi", label: "Terverifikasi" },
  { key: "menunggu_penilaian", label: "Penilaian" },
  { key: "menunggu_rekomendasi", label: "Rekomendasi" },
  { key: "menunggu_persetujuan", label: "Persetujuan" },
  { key: "disetujui", label: "Disetujui" },
  { key: "selesai", label: "Selesai" },
];

function Detail() {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const { user } = useAuth();
  const { push } = useToast();
  const [app, setApp] = useState<CredentialingApplication | null>(null);
  const [docs, setDocs] = useState<ApplicantDocument[]>([]);
  const [ops, setOps] = useState<OperatorAssignment[]>([]);
  const [asesor, setAsesor] = useState<AssessorAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!user || !id || !envConfigured) return;
    const sb = getSupabase()!;
    // Ambil langsung berdasarkan id — RLS yang menentukan visibilitas.
    const { data: found } = await sb.from("credentialing_applications")
      .select(APP_SELECT).eq("id", id).maybeSingle();
    setApp((found as CredentialingApplication) ?? null);
    if (found) {
      const [d, o, a] = await Promise.all([
        // Dokumen historis (pengajuan lama) — tampil baca-saja bila ada
        sb.from("applicant_documents").select("*").eq("application_id", id).eq("is_current", true).order("uploaded_at", { ascending: false }),
        sb.from("operator_assignments").select("*, profiles:profiles!operator_assignments_operator_id_fkey(id, full_name, username)").eq("application_id", id).eq("is_active", true),
        sb.from("assessor_assignments").select("*, profiles:profiles!assessor_assignments_assessor_id_fkey(id, full_name, username)").eq("application_id", id).eq("is_active", true),
      ]);
      setDocs((d.data as ApplicantDocument[]) ?? []);
      setOps((o.data as OperatorAssignment[]) ?? []);
      setAsesor((a.data as AssessorAssignment[]) ?? []);
    }
    setLoading(false);
  }, [id, user]);

  useEffect(() => { load(); }, [load]);

  async function submitApp() {
    if (!app) return;
    // Pengajuan terstruktur: validasi keberadaan snapshot formulir + pernyataan.
    if (!app.form_data?.pernyataan) {
      push("Lengkapi formulir data dan centang pernyataan kebenaran data pada wizard sebelum mengirim.", "error");
      return;
    }
    setSending(true);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.from("credentialing_applications").update({ status: "diajukan" }).eq("id", app.id);
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push("Pengajuan berhasil dikirim ke Operator Dinkes.");
      await load();
    } finally {
      setSending(false);
    }
  }

  if (loading) return <Spinner label="Memuat detail pengajuan..." />;
  if (!app) {
    return <EmptyState title="Pengajuan tidak ditemukan" message="ID tidak valid atau bukan milik Anda."
      action={<Link href="/asesi/pengajuan"><Button size="sm">Kembali</Button></Link>} />;
  }

  const canEdit = app.status === "draft";
  const canResubmit = app.status === "perlu_perbaikan";
  const stageIdx = TIMELINE.findIndex((t) => t.key === app.status);
  const timelineActive = stageIdx >= 0 ? stageIdx : 0;
  const hasFormData = !!app.form_data;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Pengajuan ${app.application_number}`}
        subtitle={`${APPLICATION_TYPE_LABEL[app.type]} • ${app.professions?.name ?? "-"} • ${app.facilities?.name ?? "-"}`}
        actions={
          <>
            <Link href="/asesi/pengajuan"><Button variant="ghost" size="sm"><ArrowLeft className="h-4 w-4" /> Kembali</Button></Link>
            {(canEdit || canResubmit) && (
              <Link href={`/asesi/pengajuan/baru?id=${app.id}`}>
                <Button variant={hasFormData ? "outline" : "primary"}>
                  <PencilLine className="h-4 w-4" /> {canResubmit ? "Perbaiki Data & Kirim Ulang" : hasFormData ? "Ubah Data" : "Lanjutkan Pengisian"}
                </Button>
              </Link>
            )}
            {canEdit && hasFormData && (
              <Button onClick={submitApp} loading={sending}><Send className="h-4 w-4" /> Kirim Pengajuan</Button>
            )}
          </>
        }
      />

      {/* Timeline tahapan */}
      <Card className="p-5">
        <div className="flex items-center justify-between gap-1.5 overflow-x-auto pb-1">
          {TIMELINE.map((t, i) => (
            <div key={t.key} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <div className="flex w-full items-center">
                <div className={`h-0.5 flex-1 ${i === 0 ? "opacity-0" : i <= timelineActive ? "bg-teal-600" : "bg-slate-200"}`} />
                {i < timelineActive ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-600" />
                ) : i === timelineActive ? (
                  <Circle className="h-5 w-5 shrink-0 fill-teal-600 text-teal-600" />
                ) : (
                  <Circle className="h-5 w-5 shrink-0 text-slate-300" />
                )}
                <div className={`h-0.5 flex-1 ${i === TIMELINE.length - 1 ? "opacity-0" : i < timelineActive ? "bg-teal-600" : "bg-slate-200"}`} />
              </div>
              <p className={`whitespace-nowrap text-center text-[10px] leading-tight ${i <= timelineActive ? "font-bold text-teal-700" : "text-slate-400"}`}>{t.label}</p>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <Badge tone={APPLICATION_STATUS_TONE[app.status]}>{APPLICATION_STATUS_LABEL[app.status]}</Badge>
          <span>Dibuat: {fmtDate(app.created_at)}</span>
          {app.submitted_at && <span>• Diajukan: {fmtDate(app.submitted_at)}</span>}
          {app.decided_at && <span>• Ditetapkan: {fmtDate(app.decided_at)}</span>}
          {app.completed_at && <span>• Selesai: {fmtDate(app.completed_at)}</span>}
        </div>
        {app.status === "perlu_perbaikan" && (
          <div className="mt-3 rounded-lg border border-orange-200 bg-orange-50 p-3 text-xs text-orange-800">
            <b>Catatan perbaikan dari Operator:</b> {app.revision_request ?? "-"}
            <p className="mt-1.5">Perbaiki isian data melalui tombol <b>Perbaiki Data & Kirim Ulang</b> — tanpa mengunggah dokumen.</p>
          </div>
        )}
        {app.status === "ditolak" && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            <b className="flex items-center gap-1.5"><Ban className="h-3.5 w-3.5" /> Ditolak dengan alasan:</b> {app.rejection_reason ?? "-"}
          </div>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        {/* Data formulir terstruktur */}
        <div className="space-y-5">
          {hasFormData ? (
            <FormDataView data={app.form_data!} />
          ) : (
            <Card className="p-5">
              <h3 className="mb-2 flex items-center gap-2 font-bold text-[#0F2E4C]"><FileText className="h-4 w-4 text-teal-700" /> Data Pengajuan</h3>
              <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
                Pengajuan ini dibuat sebelum kebijakan formulir terstruktur — informasinya berupa dokumen historis di samping.
              </p>
            </Card>
          )}

          {/* Dokumen historis (pengajuan lama) — baca-saja, tidak ada tombol unggah */}
          {docs.length > 0 && (
            <Card className="p-5">
              <h3 className="mb-1 font-bold text-[#0F2E4C]">Dokumen Historis</h3>
              <p className="mb-3 text-[11px] text-slate-400">Pengajuan lama berbasis dokumen — tampilan baca-saja, tidak dapat diunggah/ganti.</p>
              <div className="space-y-2.5">
                {docs.map((d) => (
                  <div key={d.id} className="rounded-xl border border-slate-200 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0F2E4C]">{d.title}</p>
                        <p className="text-[11px] text-slate-500">v{d.version} • {fmtDateTime(d.uploaded_at)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={DOC_STATUS_TONE[d.status]}>{DOC_STATUS_LABEL[d.status]}</Badge>
                        <Button size="sm" variant="ghost" onClick={() => openPrivateDocument("documents", d.file_path).catch((e) => push(e.message, "error"))} title="Pratinjau">
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    {d.verification_note && (
                      <p className="mt-2 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600"><b>Catatan verifikator:</b> {d.verification_note}</p>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 font-bold text-[#0F2E4C]"><Users className="h-4 w-4 text-teal-700" /> Operator Penangan</h3>
            <p className="mb-3 text-[11px] text-slate-400">Satu Asesi ditangani tepat 3 Operator sesuai kebijakan (dapat diatur Superadmin).</p>
            <div className="space-y-2">
              {ops.length === 0 && <p className="text-xs text-slate-400">Belum ditugaskan — menunggu pemeriksaan administrasi.</p>}
              {ops.map((o, i) => (
                <div key={o.id} className="flex items-center gap-2.5 rounded-lg bg-slate-50 p-2.5 text-xs">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-700 font-bold text-white">{i + 1}</span>
                  <div>
                    <p className="font-bold text-[#0F2E4C]">{o.profiles?.full_name}</p>
                    <p className="text-slate-500">{o.role_in_team === "ketua" ? "Ketua Tim" : "Anggota"} • ditugaskan {fmtDate(o.assigned_at)}</p>
                  </div>
                </div>
              ))}
            </div>
            {asesor.length > 0 && (
              <>
                <h4 className="mt-4 flex items-center gap-2 text-sm font-bold text-[#0F2E4C]"><ClipboardList className="h-4 w-4 text-teal-700" /> Asesor Penilai</h4>
                <div className="mt-2 space-y-2">
                  {asesor.map((a) => (
                    <div key={a.id} className="rounded-lg bg-teal-50/60 p-2.5 text-xs">
                      <p className="font-bold text-[#0F2E4C]">{a.profiles?.full_name}</p>
                      <p className="text-slate-500">Batas waktu: {a.due_date ? fmtDate(a.due_date) : "-"}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </Card>

          <Card className="p-5">
            <h3 className="mb-2 font-bold text-[#0F2E4C]">Informasi Pengajuan</h3>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between"><dt className="text-slate-500">Nomor Registrasi</dt><dd className="font-bold">{app.application_number}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Jenis</dt><dd>{APPLICATION_TYPE_LABEL[app.type]}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Profesi</dt><dd>{app.professions?.name ?? "-"}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Fasilitas</dt><dd>{app.facilities?.name ?? "-"}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Tahap</dt><dd>{app.current_stage ?? "-"}</dd></div>
            </dl>
            {app.motivation && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">{app.motivation}</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function AsesiPengajuanDetailPage() {
  return (
    <Suspense fallback={<Spinner label="Memuat..." />}>
      <Detail />
    </Suspense>
  );
}
