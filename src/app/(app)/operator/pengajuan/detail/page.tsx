"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, FileCheck2, FileX2, Send, Eye, ClipboardList, Users, FileSignature, Save,
} from "lucide-react";
import { PageHeader, Card, Badge, Button, Modal, Field, Textarea, Select, useToast, Spinner, EmptyState } from "@/components/ui";
import { openPrivateDocument } from "@/components/FileUpload";
import { FormDataView } from "@/components/FormDataView";
import { useAuth } from "@/lib/auth";
import { getSupabase, dbErrorMessage, envConfigured } from "@/lib/supabase";
import {
  APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL,
  DOC_STATUS_LABEL, DOC_STATUS_TONE, EVALUATION_STATUS_LABEL,
} from "@/lib/constants";
import { APP_SELECT } from "@/lib/queries";
import type {
  ApplicantDocument, AssessorAssignment, AssessorEvaluation, CredentialingApplication,
  OperatorAssignment,
} from "@/lib/types";
import { fmtDate, fmtDateTime } from "@/lib/utils";

interface Proposal {
  id: string;
  application_id: string;
  proposal_number: string | null;
  summary: string;
  status: string;
  proposed_at: string | null;
}

interface Reco {
  id: string;
  status: string;
}

const NEXT_ACTIONS: Record<string, { value: string; label: string; pre?: "asesor" | "reko" }[]> = {
  diajukan: [
    { value: "menunggu_verifikasi", label: "Menunggu Verifikasi" },
    { value: "dalam_pemeriksaan", label: "Mulai Pemeriksaan" },
    { value: "perlu_perbaikan", label: "Minta Perbaikan" },
    { value: "ditolak", label: "Tolak Pengajuan" },
  ],
  menunggu_verifikasi: [
    { value: "dalam_pemeriksaan", label: "Mulai Pemeriksaan" },
    { value: "terverifikasi", label: "Tandai Terverifikasi" },
    { value: "perlu_perbaikan", label: "Minta Perbaikan" },
    { value: "ditolak", label: "Tolak Pengajuan" },
  ],
  dalam_pemeriksaan: [
    { value: "terverifikasi", label: "Tandai Terverifikasi" },
    { value: "perlu_perbaikan", label: "Minta Perbaikan" },
    { value: "ditolak", label: "Tolak Pengajuan" },
    { value: "menunggu_verifikasi", label: "Kembali ke Verifikasi" },
  ],
  perlu_perbaikan: [
    { value: "menunggu_verifikasi", label: "Verifikasi Ulang" },
    { value: "terverifikasi", label: "Tandai Terverifikasi" },
  ],
  terverifikasi: [
    { value: "menunggu_penilaian", label: "Kirim ke Penilaian Asesor", pre: "asesor" },
  ],
  menunggu_penilaian: [
    { value: "dalam_penilaian", label: "Penilaian Dimulai" },
  ],
  dalam_penilaian: [
    { value: "menunggu_rekomendasi", label: "Penilaian Terkirim — Tunggu Rekomendasi" },
  ],
  menunggu_rekomendasi: [
    { value: "menunggu_persetujuan", label: "Rekomendasi Disahkan — Ajukan Persetujuan", pre: "reko" },
  ],
  selesai: [
    { value: "rekredensial", label: "Proses Rekredensial" },
  ],
};

function Detail() {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const { user } = useAuth();
  const { push } = useToast();
  const [app, setApp] = useState<CredentialingApplication | null>(null);
  const [docs, setDocs] = useState<ApplicantDocument[]>([]);
  const [ops, setOps] = useState<OperatorAssignment[]>([]);
  const [asesor, setAsesor] = useState<AssessorAssignment[]>([]);
  const [evals, setEvals] = useState<AssessorEvaluation[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [reco, setReco] = useState<Reco | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionModal, setActionModal] = useState(false);
  const [actionStatus, setActionStatus] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const [revisiDoc, setRevisiDoc] = useState<ApplicantDocument | null>(null);
  const [revisiNote, setRevisiNote] = useState("");
  const [proposalModal, setProposalModal] = useState(false);
  const [proposalText, setProposalText] = useState("");

  const load = useCallback(async () => {
    if (!id || !user || !envConfigured) return;
    const sb = getSupabase()!;
    // Ambil langsung berdasarkan id — RLS menentukan visibilitas (operator
    // non-tim tidak akan melihat baris apa pun).
    const { data: found } = await sb.from("credentialing_applications").select(APP_SELECT).eq("id", id).maybeSingle();
    setApp((found as CredentialingApplication) ?? null);
    if (found) {
      const [d, o, a, e, p, r] = await Promise.all([
        sb.from("applicant_documents").select("*").eq("application_id", id).eq("is_current", true).order("uploaded_at", { ascending: false }),
        sb.from("operator_assignments").select("*, profiles:profiles!operator_assignments_operator_id_fkey(id, full_name, username)").eq("application_id", id).eq("is_active", true),
        sb.from("assessor_assignments").select("*, profiles:profiles!assessor_assignments_assessor_id_fkey(id, full_name, username)").eq("application_id", id).eq("is_active", true),
        sb.from("assessor_evaluations").select("*, assessment_instruments(name), profiles:profiles!assessor_evaluations_assessor_id_fkey(id, full_name)").eq("application_id", id),
        sb.from("credentialing_proposals").select("*").eq("application_id", id).order("created_at", { ascending: false }),
        sb.from("assessment_recommendations").select("id, status").eq("application_id", id).maybeSingle(),
      ]);
      setDocs((d.data as ApplicantDocument[]) ?? []);
      setOps((o.data as OperatorAssignment[]) ?? []);
      setAsesor((a.data as AssessorAssignment[]) ?? []);
      setEvals((e.data as AssessorEvaluation[]) ?? []);
      setProposals((p.data as Proposal[]) ?? []);
      setReco((r.data as Reco | null) ?? null);
    }
    setLoading(false);
  }, [id, user]);

  useEffect(() => { load(); }, [load]);

  async function applyAction() {
    if (!app) return;
    // Catatan wajib — divalidasi di sisi klien agar tidak sampai ke guard DB
    if (actionStatus === "perlu_perbaikan" && !note.trim()) {
      push("Catatan perbaikan wajib diisi — catatan ini diterima asesi.", "error"); return;
    }
    if (actionStatus === "ditolak" && !note.trim()) {
      push("Alasan penolakan wajib diisi.", "error"); return;
    }
    // Prasyarat transisi (divalidasi juga oleh trigger DB; dicek di sini agar
    // operator mendapat pesan yang jelas, bukan error mentah backend).
    if (actionStatus === "menunggu_penilaian" && asesor.length === 0) {
      push("Tugaskan minimal satu asesor terlebih dahulu melalui menu Penugasan.", "error"); return;
    }
    if (actionStatus === "menunggu_persetujuan" && reco?.status !== "diajukan") {
      push("Rekomendasi penilaian belum dikirim oleh asesor — tunggu hingga rekomendasi disahkan.", "error"); return;
    }
    setBusy(true);
    try {
      const sb = getSupabase()!;
      const payload: Record<string, unknown> = { status: actionStatus };
      if (actionStatus === "perlu_perbaikan") payload.revision_request = note;
      if (actionStatus === "ditolak") payload.rejection_reason = note;
      payload.current_stage = APPLICATION_STATUS_LABEL[actionStatus as keyof typeof APPLICATION_STATUS_LABEL];
      const { error } = await sb.from("credentialing_applications").update(payload).eq("id", app.id);
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push(`Status diperbarui menjadi "${APPLICATION_STATUS_LABEL[actionStatus as keyof typeof APPLICATION_STATUS_LABEL]}". Asesi menerima notifikasi.`);
      setActionModal(false); setNote("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function verifyDoc(d: ApplicantDocument, status: string) {
    if (status === "perlu_perbaikan" && !revisiNote.trim()) {
      push("Catatan perbaikan wajib diisi.", "error"); return;
    }
    setBusyRow(d.id);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.from("applicant_documents").update({
        status,
        verification_note: status === "perlu_perbaikan" ? revisiNote : d.verification_note,
        verified_by: user!.id, verified_at: new Date().toISOString(),
      }).eq("id", d.id);
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push(`Dokumen "${d.title}" diperbarui menjadi ${DOC_STATUS_LABEL[status]}.`);
      setRevisiDoc(null); setRevisiNote("");
      await load();
    } finally {
      setBusyRow(null);
    }
  }

  async function saveProposal() {
    if (!proposalText.trim()) { push("Isi ringkasan usulan.", "error"); return; }
    setBusy(true);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.from("credentialing_proposals").insert({
        application_id: app!.id, summary: proposalText, status: "diajukan", proposed_by: user!.id,
      });
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push("Usulan kredensial tersimpan.");
      setProposalModal(false); setProposalText("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner label="Memuat detail pengajuan..." />;
  if (!app) {
    return <EmptyState title="Pengajuan tidak ditemukan" message="ID tidak valid atau di luar kewenangan Anda (hanya pengajuan yang Anda tangani yang dapat dibuka)."
      action={<Link href="/operator/pengajuan"><Button size="sm">Kembali</Button></Link>} />;
  }

  // Prasyarat transisi dinilai untuk menonaktifkan opsi yang belum bisa dijalankan
  const actions = (NEXT_ACTIONS[app.status] ?? []).filter((a) => {
    if (a.pre === "asesor") return asesor.length > 0;
    if (a.pre === "reko") return reco?.status === "diajukan";
    return true;
  });
  const canManage = actions.length > 0;
  const isTeamMember = ops.some((o) => o.operator_id === user?.id);

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Pengajuan ${app.application_number}`}
        subtitle={`${app.profiles?.full_name ?? "-"} • ${APPLICATION_TYPE_LABEL[app.type]} • ${app.professions?.name ?? "-"} • ${app.facilities?.name ?? "-"}`}
        actions={
          <>
            <Link href="/operator/pengajuan"><Button variant="ghost" size="sm"><ArrowLeft className="h-4 w-4" /> Kembali</Button></Link>
            {canManage && (
              <Button onClick={() => { setActionStatus(actions[0].value); setActionModal(true); }} variant="secondary">
                <Send className="h-4 w-4" /> Tindak Lanjut Status
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          {/* Data formulir terstruktur (pengajuan baru) — identitas, pendidikan,
              STR/SIP, kompetensi & pelatihan, pengalaman kerja, foto 4×6 cm */}
          {app.form_data && <FormDataView data={app.form_data} />}

          {/* Dokumen historis: hanya untuk pengajuan lama (sebelum kebijakan
              formulir terstruktur). Pengajuan baru tidak menerima dokumen. */}
          {(docs.length > 0 || !app.form_data) && (
          <Card className="p-5">
            <h3 className="mb-1 font-bold text-[#0F2E4C]">Dokumen Historis</h3>
            <p className="mb-3 text-[11px] text-slate-400">
              {app.form_data
                ? "Pengajuan lama berbasis dokumen — tampilan baca-saja."
                : "Pengajuan lama berbasis dokumen: periksa kelengkapan berkas; tandai terverifikasi atau minta perbaikan dengan catatan."}
            </p>
            {docs.length === 0 ? (
              <p className="text-xs text-slate-400">Belum ada dokumen diunggah.</p>
            ) : (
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
                        <Button size="sm" variant="ghost" onClick={() => openPrivateDocument("documents", d.file_path).catch((e) => push(e.message, "error"))}>
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => verifyDoc(d, "terverifikasi")} title="Verifikasi dokumen">
                          <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => { setRevisiDoc(d); setRevisiNote(""); }} title="Minta perbaikan dokumen">
                          <FileX2 className="h-3.5 w-3.5 text-orange-500" />
                        </Button>
                      </div>
                    </div>
                    {d.verification_note && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600"><b>Catatan:</b> {d.verification_note}</p>}
                  </div>
                ))}
              </div>
            )}
          </Card>
          )}

          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 font-bold text-[#0F2E4C]"><ClipboardList className="h-4 w-4 text-teal-700" /> Hasil Penilaian Asesor</h3>
            {evals.length === 0 ? (
              <p className="text-xs text-slate-400">Belum ada penilaian. Operator tidak boleh mengubah hasil penilaian Asesor secara sepihak.</p>
            ) : (
              <div className="space-y-2.5">
                {evals.map((e) => (
                  <div key={e.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-[#0F2E4C]">{e.assessment_instruments?.name ?? "Instrumen"} — {e.profiles?.full_name}</p>
                      <div className="flex items-center gap-2">
                        {e.total_score !== null && <span className="font-bold text-teal-700">Skor: {e.total_score}</span>}
                        <Badge tone={e.status === "dikirim" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : e.status === "dikoreksi" ? "bg-orange-50 text-orange-700 border-orange-200" : "bg-slate-100 text-slate-600 border-slate-200"}>
                          {EVALUATION_STATUS_LABEL[e.status]}
                        </Badge>
                      </div>
                    </div>
                    {e.summary && <p className="mt-1.5 text-slate-600">Ringkasan: {e.summary}</p>}
                    {e.recommendations && <p className="mt-1 text-slate-600">Rekomendasi: {e.recommendations}</p>}
                    {e.status === "dikirim" && (
                      <Button size="sm" variant="outline" className="mt-2" loading={busyRow === e.id}
                        onClick={async () => {
                          const alasan = window.prompt("Alasan koreksi (wajib, tercatat pada audit log):");
                          if (!alasan?.trim()) return;
                          setBusyRow(e.id);
                          try {
                            const sb = getSupabase()!;
                            const { error } = await sb.from("assessor_evaluations").update({
                              status: "dikoreksi", correction_note: alasan,
                            }).eq("id", e.id);
                            if (error) { push(dbErrorMessage(error), "error"); return; }
                            push("Penilaian dibuka untuk koreksi (status: dikoreksi). Perubahan selanjutnya oleh Asesor tercatat pada audit log.");
                            await load();
                          } finally {
                            setBusyRow(null);
                          }
                        }}>
                        Otorisasi Koreksi Penilaian
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <h3 className="mb-3 font-bold text-[#0F2E4C]">Informasi</h3>
            <dl className="space-y-2 text-xs">
              <InfoRow label="Nomor" value={app.application_number} />
              <InfoRow label="Status" value={APPLICATION_STATUS_LABEL[app.status]} />
              <InfoRow label="Asesi" value={app.profiles?.full_name ?? "-"} />
              <InfoRow label="Username" value={app.profiles?.username ?? "-"} />
              <InfoRow label="NIK" value={app.profiles?.nik ?? "-"} />
              <InfoRow label="Telepon" value={app.profiles?.phone ?? "-"} />
              <InfoRow label="Diajukan" value={app.submitted_at ? fmtDateTime(app.submitted_at) : "-"} />
              <InfoRow label="Tahap" value={app.current_stage ?? "-"} />
            </dl>
            {app.form_data?.pernyataan && (
              <p className="mt-3 rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-[11px] text-emerald-800">
                <b>Pernyataan kebenaran data:</b> disetujui pemohon saat pengiriman.
              </p>
            )}
            {app.revision_request && app.status === "perlu_perbaikan" && (
              <p className="mt-3 rounded-lg bg-orange-50 border border-orange-200 p-2.5 text-[11px] text-orange-800">
                <b>Permintaan perbaikan aktif:</b> {app.revision_request}
              </p>
            )}
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-bold text-[#0F2E4C]"><Users className="h-4 w-4 text-teal-700" /> Tim Asesor Penilai</h3>
              <Badge tone={asesor.filter((x) => x.is_active).length >= 3 ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}>
                {asesor.filter((x) => x.is_active).length >= 3 ? "Penugasan Lengkap" : `Belum Lengkap (${asesor.filter((x) => x.is_active).length}/3)`}
              </Badge>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {[0, 1, 2].map((slot) => {
                const a = asesor.filter((x) => x.is_active)[slot];
                const ev = a ? evals.find((e) => e.assessor_id === a.assessor_id) : undefined;
                return a ? (
                  <div key={a.id} className="rounded-lg bg-teal-50/60 border border-teal-200 p-2.5 text-xs">
                    <p className="font-bold text-[#0F2E4C]">{slot + 1}. {a.profiles?.full_name}</p>
                    <p className="text-slate-500">ditugaskan {fmtDate(a.assigned_at)}</p>
                    <p className={ev?.status === "dikirim" ? "mt-1 font-semibold text-emerald-700" : "mt-1 text-slate-400"}>
                      {ev ? (ev.status === "dikirim" ? "Penilaian terkirim ✓" : ev.status === "dikoreksi" ? "Dikoreksi — menunggu asesor" : "Penilaian diisi") : "Belum menilai"}
                    </p>
                  </div>
                ) : (
                  <div key={slot} className="rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-2.5 text-xs text-slate-400">
                    Slot {slot + 1} — kosong
                  </div>
                );
              })}
            </div>
            <Link href="/operator/penugasan" className="mt-3 inline-block text-[11px] font-semibold text-teal-700 hover:underline">
              Kelola penugasan tim asesor →
            </Link>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-bold text-[#0F2E4C]"><FileSignature className="h-4 w-4 text-teal-700" /> Usulan Kredensial</h3>
              {isTeamMember && ["dalam_pemeriksaan", "terverifikasi", "menunggu_penilaian"].includes(app.status) && (
                <Button size="sm" variant="outline" onClick={() => setProposalModal(true)}>Buat Usulan</Button>
              )}
            </div>
            {proposals.length === 0 ? (
              <p className="text-xs text-slate-400">Belum ada usulan tersimpan.</p>
            ) : (
              <div className="space-y-2">
                {proposals.map((p) => (
                  <div key={p.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                    <p className="text-slate-600">{p.summary}</p>
                    <p className="mt-1 text-[10px] text-slate-400">{fmtDateTime(p.proposed_at)} • status: {p.status}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <Modal open={actionModal} onClose={() => setActionModal(false)} title="Tindak Lanjut Status Pengajuan">
        <div className="space-y-4">
          {actions.length === 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Belum ada tindak lanjut yang dapat dijalankan saat ini.
              {app.status === "terverifikasi" && " Tugaskan asesor terlebih dahulu pada menu Penugasan Tim & Asesor."}
              {app.status === "menunggu_rekomendasi" && " Menunggu asesor mengirim rekomendasi kewenangan klinis."}
            </div>
          ) : (
            <>
              <Field label="Status Tujuan" required>
                <Select value={actionStatus} onChange={(e) => setActionStatus(e.target.value)}>
                  {actions.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                </Select>
              </Field>
              {app.status === "selesai" && actionStatus === "rekredensial" && (
                <p className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-[11px] text-sky-800">
                  Menandai pengajuan masuk masa rekredensial. Setelah ini asesi membuat pengajuan rekredensial baru;
                  status rekredensial merupakan tahap akhir untuk pengajuan ini.
                </p>
              )}
              <Field label="Catatan" hint={actionStatus === "perlu_perbaikan" ? "Catatan perbaikan dikirim ke Asesi (wajib)" : actionStatus === "ditolak" ? "Alasan penolakan wajib diisi" : "Opsional"}>
                <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Tuliskan catatan..." />
              </Field>
              <p className="rounded-lg bg-slate-50 p-3 text-[11px] text-slate-500">
                Alur status divalidasi di backend: transisi tidak sah akan ditolak sistem dan seluruh perubahan
                tercatat pada audit log.
              </p>
              <Button className="w-full" loading={busy} onClick={applyAction}>Terapkan</Button>
            </>
          )}
        </div>
      </Modal>

      <Modal open={!!revisiDoc} onClose={() => setRevisiDoc(null)} title="Minta Perbaikan Dokumen">
        <p className="mb-3 text-sm text-slate-600">Dokumen: <b>{revisiDoc?.title}</b></p>
        <Field label="Catatan Perbaikan" required>
          <Textarea value={revisiNote} onChange={(e) => setRevisiNote(e.target.value)} placeholder="cth: STR terblur, unggah ulang dengan resolusi jelas" />
        </Field>
        <Button className="mt-4 w-full" loading={busyRow === revisiDoc?.id} onClick={() => revisiDoc && verifyDoc(revisiDoc, "perlu_perbaikan")}>
          Kirim Permintaan Perbaikan
        </Button>
      </Modal>

      <Modal open={proposalModal} onClose={() => setProposalModal(false)} title="Buat Usulan Kredensial">
        <Field label="Ringkasan Usulan" required hint="Ringkasan hasil pemeriksaan administrasi dan usulan tindak lanjut">
          <Textarea value={proposalText} onChange={(e) => setProposalText(e.target.value)} className="min-h-[120px]" />
        </Field>
        <Button className="mt-4 w-full" loading={busy} onClick={saveProposal}><Save className="h-4 w-4" /> Simpan Usulan</Button>
      </Modal>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="truncate text-right font-semibold text-slate-700">{value}</dd>
    </div>
  );
}

export default function OperatorPengajuanDetailPage() {
  return (
    <Suspense fallback={<Spinner label="Memuat..." />}>
      <Detail />
    </Suspense>
  );
}
