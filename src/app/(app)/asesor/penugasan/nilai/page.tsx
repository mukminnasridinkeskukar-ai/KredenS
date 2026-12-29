"use client";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save, Send, Eye, FileText, AlertTriangle } from "lucide-react";
import { PageHeader, Card, Badge, Button, Field, Textarea, Input, useToast, Spinner, EmptyState } from "@/components/ui";
import { openPrivateDocument } from "@/components/FileUpload";
import { FormDataView } from "@/components/FormDataView";
import { useAuth } from "@/lib/auth";
import { getSupabase, dbErrorMessage, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL, DOC_STATUS_LABEL, DOC_STATUS_TONE, RECOMMENDATION_LABEL } from "@/lib/constants";
import { APP_SELECT } from "@/lib/queries";
import type {
  ApplicantDocument, AssessorAssignment, AssessorEvaluation, AssessmentDetail,
  AssessmentInstrument, AssessmentRecommendation, ClinicalAuthorityItem, CredentialingApplication,
} from "@/lib/types";
import { fmtDate, fmtDateTime, cn } from "@/lib/utils";

function NilaiPage() {
  const params = useSearchParams();
  const assignmentId = params.get("assignment") ?? "";
  const { user } = useAuth();
  const { push } = useToast();

  const [assignment, setAssignment] = useState<AssessorAssignment | null>(null);
  const [app, setApp] = useState<CredentialingApplication | null>(null);
  const [docs, setDocs] = useState<ApplicantDocument[]>([]);
  const [instruments, setInstruments] = useState<AssessmentInstrument[]>([]);
  const [evals, setEvals] = useState<AssessorEvaluation[]>([]);
  const [details, setDetails] = useState<Record<string, AssessmentDetail[]>>({});
  const [reco, setReco] = useState<AssessmentRecommendation | null>(null);
  const [recoForm, setRecoForm] = useState({ recommendation: "setuju", summary: "" });
  const [recoItems, setRecoItems] = useState<string[]>([]);
  const [authorityItems, setAuthorityItems] = useState<ClinicalAuthorityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const load = useCallback(async () => {
    if (!user || !assignmentId || !envConfigured) return;
    const sb = getSupabase()!;
    const { data: a } = await sb.from("assessor_assignments").select("*").eq("id", assignmentId).maybeSingle();
    if (!a || (a as AssessorAssignment).assessor_id !== user.id) { setForbidden(true); setLoading(false); return; }
    const asg = a as AssessorAssignment;
    setAssignment(asg);
    const { data: appData } = await sb.from("credentialing_applications").select(APP_SELECT)
      .eq("id", asg.application_id).maybeSingle();
    const appRow = (appData as CredentialingApplication) ?? null;
    setApp(appRow);
    const [d, ins, ev, rc] = await Promise.all([
      sb.from("applicant_documents").select("*").eq("application_id", asg.application_id).eq("is_current", true).order("uploaded_at", { ascending: false }),
      sb.from("assessment_instruments").select("*").eq("is_active", true).order("name"),
      sb.from("assessor_evaluations").select("*, assessment_instruments(*)").eq("assignment_id", asg.id),
      sb.from("assessment_recommendations").select("*").eq("application_id", asg.application_id).maybeSingle(),
    ]);
    setDocs((d.data as ApplicantDocument[]) ?? []);
    setInstruments((ins.data as AssessmentInstrument[]) ?? []);
    const evalRows = (ev.data as AssessorEvaluation[]) ?? [];
    setEvals(evalRows);
    if (evalRows.length) {
      const { data: det } = await sb.from("assessment_details").select("*").in("evaluation_id", evalRows.map((e) => e.id));
      const byEval: Record<string, AssessmentDetail[]> = {};
      for (const row of (det as AssessmentDetail[]) ?? []) {
        (byEval[row.evaluation_id] ??= []).push(row);
      }
      setDetails(byEval);
    }
    const r = (rc.data as AssessmentRecommendation) ?? null;
    setReco(r);
    if (r) {
      setRecoForm({ recommendation: r.recommendation, summary: r.recommendation_summary ?? "" });
      setRecoItems((r.recommended_authorities ?? []).map((x) => x.item_id));
    }
    // Item kewenangan klinis sesuai profesi asesi — untuk pemilihan rekomendasi
    if (appRow?.profession_id) {
      const { data: items } = await sb.from("clinical_authority_items").select("*")
        .eq("profession_id", appRow.profession_id).eq("is_active", true).order("code");
      setAuthorityItems((items as ClinicalAuthorityItem[]) ?? []);
    }
    setLoading(false);
  }, [assignmentId, user]);

  useEffect(() => { load(); }, [load]);

  // Maksimum teoretis dihitung dari DEFINISI instrumen (bukan dari baris yang
  // sudah diisi) agar persentase tidak menipu bila ada item yang belum diisi.
  const insMaxAll = useMemo(
    () => instruments.reduce((s, ins) => s + (ins.components ?? []).reduce((x, c) => x + c.items.reduce((y, i) => y + i.max_score, 0), 0), 0),
    [instruments]
  );

  const totalScore = useMemo(() => {
    let total = 0;
    for (const e of evals) {
      for (const d of details[e.id] ?? []) {
        if (typeof d.score === "number") total += d.score;
      }
    }
    return { total, max: insMaxAll, pct: insMaxAll > 0 ? Math.round((total / insMaxAll) * 100) : 0 };
  }, [evals, details, insMaxAll]);

  async function ensureEvaluation(instrumentId: string): Promise<string> {
    const sb = getSupabase()!;
    const existing = evals.find((e) => e.instrument_id === instrumentId);
    if (existing) return existing.id;
    const { data, error } = await sb.from("assessor_evaluations").insert({
      application_id: assignment!.application_id,
      assignment_id: assignment!.id,
      assessor_id: user!.id,
      instrument_id: instrumentId,
      status: "draft",
    }).select("id").single();
    if (error) throw error;
    await load();
    return (data as { id: string }).id;
  }

  async function saveEvaluation(e: AssessorEvaluation) {
    setBusy(true);
    try {
      const sb = getSupabase()!;
      const rows = details[e.id] ?? [];
      let sum = 0;
      for (const d of rows) { if (typeof d.score === "number") sum += d.score; }
      const { error } = await sb.from("assessor_evaluations").update({
        total_score: sum, summary: e.summary ?? null, recommendations: e.recommendations ?? null,
      }).eq("id", e.id);
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push("Penilaian tersimpan sebagai draft.");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function sendEvaluation(e: AssessorEvaluation) {
    setBusy(true);
    try {
      const sb = getSupabase()!;
      // Kelengkapan dihitung terhadap DEFINISI instrumen: seluruh item wajib
      // bernilai (0 pun dianggap sah) sebelum penilaian dapat dikirim.
      const instrument = instruments.find((i) => i.id === e.instrument_id);
      const expected = (instrument?.components ?? []).flatMap((c) => c.items.map((i) => i.key));
      const rows = details[e.id] ?? [];
      const missing = expected.filter((k) => !rows.some((r) => r.item_key === k && typeof r.score === "number"));
      if (expected.length === 0) { push("Instrumen tidak memiliki item penilaian.", "error"); return; }
      if (missing.length) {
        push(`${missing.length} item penilaian belum diberi skor. Isi semua item (isi 0 bila memang nol).`, "error"); return;
      }
      let sum = 0;
      for (const d of rows) { if (typeof d.score === "number") sum += d.score; }
      const { error } = await sb.from("assessor_evaluations").update({
        total_score: sum, summary: e.summary ?? null, recommendations: e.recommendations ?? null, status: "dikirim",
      }).eq("id", e.id);
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push("Hasil penilaian dikirim. Jejak audit tercatat — perubahan selanjutnya hanya melalui prosedur koreksi Operator.");
      await load();
    } finally {
      setBusy(false);
    }
  }

  /** Simpan skor: upsert anti-race + nilai dijepit ke rentang 0..max_score.
   *  Dipanggil saat blur (bukan tiap ketikan) agar tidak menulis per keystroke. */
  async function saveScore(evalId: string, detail: AssessmentDetail | undefined, comp: { key: string; name: string; max_score: number }, category: string, raw: number | null) {
    const score = raw === null ? null : Math.min(Math.max(0, raw), comp.max_score);
    setBusyRow(`${evalId}:${comp.key}`);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.from("assessment_details").upsert({
        evaluation_id: evalId, item_key: comp.key, item_name: comp.name, category,
        max_score: comp.max_score, score,
      }, { onConflict: "evaluation_id,item_key" });
      if (error) { push(dbErrorMessage(error), "error"); return; }
      setDetails((prev) => {
        const list = prev[evalId] ?? [];
        const exists = list.some((r) => r.item_key === comp.key);
        return {
          ...prev,
          [evalId]: exists
            ? list.map((r) => (r.item_key === comp.key ? { ...r, score } : r))
            : [...list, { id: `tmp-${comp.key}`, evaluation_id: evalId, item_key: comp.key, item_name: comp.name, category, max_score: comp.max_score, score, notes: null }],
        };
      });
    } finally {
      setBusyRow(null);
    }
  }

  async function saveReco(kirim: boolean) {
    if (kirim && !recoForm.summary.trim()) {
      push("Ringkasan rekomendasi wajib diisi.", "error"); return;
    }
    setBusy(true);
    try {
      const sb = getSupabase()!;
      const items = recoItems.map((item_id) => ({ item_id }));
      if (reco && reco.assessor_id === user!.id && reco.status === "draft") {
        const { error } = await sb.from("assessment_recommendations").update({
          recommendation: recoForm.recommendation, recommendation_summary: recoForm.summary,
          recommended_authorities: items, status: kirim ? "diajukan" : "draft",
        }).eq("id", reco.id);
        if (error) { push(dbErrorMessage(error), "error"); return; }
      } else if (!reco) {
        const { error } = await sb.from("assessment_recommendations").insert({
          application_id: assignment!.application_id,
          assessor_id: user!.id,
          recommendation: recoForm.recommendation,
          recommendation_summary: recoForm.summary,
          recommended_authorities: items,
          status: kirim ? "diajukan" : "draft",
        });
        if (error) { push(dbErrorMessage(error), "error"); return; }
      } else {
        push(reco.status === "draft"
          ? "Draft rekomendasi dibuat oleh asesor lain pada pengajuan ini — hanya pemiliknya yang dapat mengubah."
          : "Rekomendasi sudah dikirim sebelumnya dan tidak dapat diubah langsung.", "error");
        return;
      }
      push(kirim ? "Rekomendasi kewenangan klinis dikirim kepada pihak berwenang." : "Rekomendasi tersimpan sebagai draft.");
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner label="Memuat penilaian..." />;
  if (forbidden || !assignment || !app) {
    return <EmptyState title="Penugasan tidak ditemukan" message="ID tidak valid atau bukan penugasan Anda."
      action={<Link href="/asesor/penugasan"><Button size="sm">Kembali</Button></Link>} />;
  }

  const editable = evals.every((e) => e.status === "draft" || e.status === "dikoreksi");

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Penilaian ${app.application_number}`}
        subtitle={`${app.profiles?.full_name ?? "-"} • ${APPLICATION_TYPE_LABEL[app.type]} • ${app.professions?.name ?? "-"} • ${app.facilities?.name ?? "-"}`}
        actions={
          <>
            <Link href="/asesor/penugasan"><Button variant="ghost" size="sm"><ArrowLeft className="h-4 w-4" /> Kembali</Button></Link>
            <Badge tone={APPLICATION_STATUS_TONE[app.status]}>{APPLICATION_STATUS_LABEL[app.status]}</Badge>
          </>
        }
      />

      {!editable && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          Penilaian sudah dikirim. Perubahan hanya dapat dilakukan melalui prosedur koreksi yang diotorisasi Operator
          (status menjadi "Dikoreksi") — seluruh perubahan tercatat pada audit log.
        </div>
      )}

      {/* Data formulir terstruktur (pengajuan baru) — landasan penilaian asesor */}
      {app.form_data && <FormDataView data={app.form_data} />}

      {/* Dokumen historis (pengajuan lama) — baca-saja */}
      {(docs.length > 0 || !app.form_data) && (
      <Card className="p-5">
        <h3 className="mb-3 font-bold text-[#0F2E4C]">Dokumen Historis Asesi</h3>
        {docs.length === 0 ? (
          <p className="text-xs text-slate-400">Tidak ada dokumen (pengajuan berbasis data terstruktur).</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {docs.map((d) => (
              <button key={d.id} onClick={() => openPrivateDocument("documents", d.file_path).catch((e) => push(e.message, "error"))}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-left text-xs hover:border-teal-500">
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 font-bold text-[#0F2E4C]"><FileText className="h-3.5 w-3.5 text-teal-600" /> {d.title}</span>
                  <span className="mt-0.5 block truncate text-slate-400">{d.file_name}</span>
                </span>
                <Badge tone={DOC_STATUS_TONE[d.status]}>{DOC_STATUS_LABEL[d.status]}</Badge>
              </button>
            ))}
          </div>
        )}
        {app.motivation && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600"><b>Motivasi asesi:</b> {app.motivation}</p>}
      </Card>
      )}

      {/* Instrumen penilaian */}
      {instruments.map((ins) => {
        const evaluation = evals.find((e) => e.instrument_id === ins.id);
        const rows = evaluation ? (details[evaluation.id] ?? []) : [];
        const insTotal = rows.reduce((s, r) => s + (typeof r.score === "number" ? r.score : 0), 0);
        const insMax = (ins.components ?? []).reduce((s, c) => s + c.items.reduce((x, i) => x + i.max_score, 0), 0);
        return (
          <Card key={ins.id} className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-[#0F2E4C]">{ins.name}</h3>
                {ins.description && <p className="mt-0.5 text-xs text-slate-500">{ins.description}</p>}
              </div>
              {evaluation ? (
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-teal-700">{insTotal}/{insMax}</span>
                  <Badge tone={evaluation.status === "dikirim" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : evaluation.status === "dikoreksi" ? "bg-orange-50 text-orange-700 border-orange-200" : "bg-slate-100 text-slate-600 border-slate-200"}>
                    {evaluation.status === "draft" ? "Draft" : evaluation.status === "dikirim" ? "Dikirim" : "Dikoreksi"}
                  </Badge>
                </div>
              ) : (
                <Button size="sm" variant="outline" loading={busyRow === `new-${ins.id}`}
                  onClick={async () => {
                    setBusyRow(`new-${ins.id}`);
                    try { await ensureEvaluation(ins.id); } catch (e) { push((e as Error).message, "error"); } finally { setBusyRow(null); }
                  }}>
                  Mulai Penilaian
                </Button>
              )}
            </div>

            {evaluation && (
              <>
                <div className="mt-4 space-y-4">
                  {(ins.components ?? []).map((c) => (
                    <div key={c.key}>
                      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-teal-700">{c.title}</p>
                      <div className="space-y-2">
                        {c.items.map((it) => {
                          const row = rows.find((r) => r.item_key === it.key);
                          const locked = evaluation.status === "dikirim";
                          return (
                            <div key={it.key} className={cn("flex flex-col gap-2 rounded-lg border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between", locked && "opacity-70")}>
                              <p className="text-xs text-slate-700 sm:max-w-[65%]">{it.name}</p>
                              <div className="flex items-center gap-2">
                                <Input
                                  type="number" min={0} max={it.max_score} disabled={locked}
                                  defaultValue={typeof row?.score === "number" ? row.score : ""}
                                  key={`${evaluation.id}-${it.key}-${row?.score ?? "x"}`}
                                  onBlur={(e) => {
                                    const v = e.target.value === "" ? null : Number(e.target.value);
                                    if (v !== (row?.score ?? null)) saveScore(evaluation.id, row, it, c.title, v);
                                  }}
                                  className="w-24 text-center" placeholder="0"
                                />
                                <span className="text-xs text-slate-400">/ {it.max_score}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="Catatan / Ringkasan Penilaian">
                    <Textarea disabled={evaluation.status === "dikirim"}
                      value={evaluation.summary ?? ""}
                      onChange={(e) => setEvals((prev) => prev.map((x) => (x.id === evaluation.id ? { ...x, summary: e.target.value } : x)))}
                      placeholder="Ringkasan temuan penilaian" />
                  </Field>
                  <Field label="Rekomendasi Penilaian">
                    <Textarea disabled={evaluation.status === "dikirim"}
                      value={evaluation.recommendations ?? ""}
                      onChange={(e) => setEvals((prev) => prev.map((x) => (x.id === evaluation.id ? { ...x, recommendations: e.target.value } : x)))}
                      placeholder="Rekomendasi kompetensi dan catatan bagi penetapan kewenangan klinis" />
                  </Field>
                </div>

                {evaluation.correction_note && (
                  <p className="mt-3 rounded-lg border border-orange-200 bg-orange-50 p-3 text-xs text-orange-800">
                    <b>Instruksi koreksi dari Operator:</b> {evaluation.correction_note} — {fmtDateTime(evaluation.corrected_at)}
                  </p>
                )}

                {evaluation.status !== "dikirim" && (
                  <div className="mt-4 flex gap-2">
                    <Button variant="outline" loading={busy} onClick={() => saveEvaluation(evaluation)}>
                      <Save className="h-4 w-4" /> Simpan Draft
                    </Button>
                    <Button loading={busy} onClick={() => sendEvaluation(evaluation)}>
                      <Send className="h-4 w-4" /> Kirim Hasil Penilaian
                    </Button>
                  </div>
                )}
              </>
            )}
          </Card>
        );
      })}

      {/* Rekomendasi kewenangan klinis */}
      <Card className="p-5">
        <h3 className="mb-1 font-bold text-[#0F2E4C]">Rekomendasi Kewenangan Klinis</h3>
        <p className="mb-4 text-xs text-slate-500">
          Rekomendasi diteruskan melalui proses persetujuan berwenang; penetapan kewenangan klinis dilakukan
          pimpinan Puskesmas (Permenkes 13/2025 Ps.178 ayat 5) — bukan oleh asesor.
        </p>
        {reco && reco.status !== "draft" ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs">
            <p><b>Rekomendasi:</b> {RECOMMENDATION_LABEL[reco.recommendation]}</p>
            <p className="mt-1 text-slate-600">{reco.recommendation_summary}</p>
            <p className="mt-2 text-[10px] text-slate-400">Status: {reco.status === "diajukan" ? "Diajukan — menunggu penetapan" : reco.status} • {fmtDateTime(reco.updated_at)}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {reco && reco.status === "draft" && (
              <p className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-[11px] text-sky-800">
                Draft rekomendasi tersedia (dibuat pada {fmtDateTime(reco.created_at)}). Lanjutkan mengisi lalu kirim.
              </p>
            )}
            <Field label="Rekomendasi" required>
              <select value={recoForm.recommendation} onChange={(e) => setRecoForm((f) => ({ ...f, recommendation: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none">
                {Object.entries(RECOMMENDATION_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field label="Ringkasan Rekomendasi" required hint="Uraikan dasar rekomendasi dan catatan penting">
              <Textarea value={recoForm.summary} onChange={(e) => setRecoForm((f) => ({ ...f, summary: e.target.value }))} />
            </Field>
            {recoForm.recommendation !== "tidak_setuju" && authorityItems.length > 0 && (
              <Field label="Usulan Kewenangan Klinis" hint="Centang item kewenangan yang direkomendasikan sesuai hasil penilaian (menjadi masukan bagi penetapan pimpinan Puskesmas)">
                <div className="grid gap-2 sm:grid-cols-2">
                  {authorityItems.map((it) => (
                    <label key={it.id} className={cn(
                      "flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-xs transition",
                      recoItems.includes(it.id) ? "border-teal-500 bg-teal-50/60" : "border-slate-200 hover:border-teal-400"
                    )}>
                      <input type="checkbox" className="mt-0.5 accent-teal-700" checked={recoItems.includes(it.id)}
                        onChange={(e) => setRecoItems((prev) => (e.target.checked ? [...prev, it.id] : prev.filter((x) => x !== it.id)))} />
                      <span>
                        <b className="text-[#0F2E4C]">{it.code} — {it.name}</b>
                        {it.description && <span className="mt-0.5 block text-[11px] text-slate-500">{it.description}</span>}
                      </span>
                    </label>
                  ))}
                </div>
              </Field>
            )}
            <Field label="Skor Keseluruhan Saat Ini">
              <Input value={`${totalScore.total} / ${totalScore.max} (${totalScore.pct}%)`} disabled />
            </Field>
            <div className="flex gap-2">
              <Button variant="outline" loading={busy} onClick={() => saveReco(false)}>Simpan Draft</Button>
              <Button loading={busy} onClick={() => saveReco(true)}><Send className="h-4 w-4" /> Kirim Rekomendasi</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

export default function AsesorNilaiPage() {
  return (
    <Suspense fallback={<Spinner label="Memuat..." />}>
      <NilaiPage />
    </Suspense>
  );
}
