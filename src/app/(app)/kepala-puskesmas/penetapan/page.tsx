"use client";
import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, ClipboardList, FileSignature } from "lucide-react";
import { PageHeader, Card, Badge, Button, Modal, Field, Input, Textarea, useToast, Spinner, EmptyState } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase, dbErrorMessage, envConfigured } from "@/lib/supabase";
import { APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { APP_SELECT, fetchSettings, fetchMyFacility, settingNumber } from "@/lib/queries";
import type {
  AssessmentRecommendation, ClinicalAuthorityItem,
  CredentialingApplication,
} from "@/lib/types";
import { fmtDate, fmtDateTime } from "@/lib/utils";

interface PendingApp extends CredentialingApplication {
  reco?: AssessmentRecommendation;
}

export default function KepalaPuskesmasPenetapanPage() {
  const { user } = useAuth();
  const { push } = useToast();
  const [pending, setPending] = useState<PendingApp[] | null>(null);
  const [items, setItems] = useState<ClinicalAuthorityItem[]>([]);
  const [validityYears, setValidityYears] = useState(5);
  const [letterDays, setLetterDays] = useState(5);
  const [penetapanAuthority, setPenetapanAuthority] = useState("kepala_puskesmas");
  const [modal, setModal] = useState<PendingApp | null>(null);
  const [pick, setPick] = useState<Record<string, boolean>>({});
  const [scopes, setScopes] = useState<Record<string, string>>({});
  const [signatoryName, setSignatoryName] = useState("");
  const [signatoryPosition, setSignatoryPosition] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [noFacility, setNoFacility] = useState(false);

  const load = useCallback(async () => {
    if (!user || !envConfigured) return;
    const sb = getSupabase()!;
    const settings = await fetchSettings(sb, ["penetapan_authority", "letter_issued_days"]);
    const authSetting = ((settings["penetapan_authority"] as { value?: string })?.value) ?? "kepala_puskesmas";
    setPenetapanAuthority(authSetting);
    setLetterDays(await settingNumber(sb, "letter_issued_days", 5));
    // Dalam mode 'dinkes', penetapan dilakukan Operator Dinkes — kepala hanya melihat info.
    if (authSetting === "dinkes") { setPending([]); setEffectiveDate(new Date().toISOString().slice(0, 10)); return; }
    const fid = await fetchMyFacility(sb, user.id);
    if (!fid) { setNoFacility(true); setPending([]); return; }
    const { data: appRows } = await sb.from("credentialing_applications").select(APP_SELECT)
      .eq("facility_id", fid).eq("status", "menunggu_persetujuan").order("updated_at", { ascending: false });
    const apps = (appRows as CredentialingApplication[]) ?? [];
    const recos: Record<string, AssessmentRecommendation> = {};
    if (apps.length) {
      const { data: r } = await sb.from("assessment_recommendations").select("*").in("application_id", apps.map((a) => a.id));
      for (const row of (r as AssessmentRecommendation[]) ?? []) recos[row.application_id] = row;
    }
    setPending(apps.map((a) => ({ ...a, reco: recos[a.id] })));
    const [it, years] = await Promise.all([
      sb.from("clinical_authority_items").select("*, professions(name)").eq("is_active", true).order("code"),
      settingNumber(sb, "authority_validity_years", 5),
    ]);
    setItems((it.data as ClinicalAuthorityItem[]) ?? []);
    setValidityYears(years);
    setEffectiveDate(new Date().toISOString().slice(0, 10));
  }, [user]);

  useEffect(() => { load(); }, [load]);

  async function recordDecision() {
    if (!modal) return;
    // Rekomendasi proses yang sah wajib ada sebelum penetapan
    if (modal.reco?.status !== "diajukan") {
      push("Penetapan tidak dapat dilakukan: rekomendasi asesor belum dikirim/disahkan.", "error"); return;
    }
    if (modal.reco.recommendation === "tidak_setuju") {
      push("Rekomendasi asesor adalah TIDAK SETUJU — penetapan tidak dapat dilakukan. Kembalikan ke Operator untuk proses penolakan.", "error"); return;
    }
    const selected = items.filter((i) => pick[i.id]);
    if (selected.length === 0) { push("Pilih minimal satu kewenangan klinis.", "error"); return; }
    if (!signatoryName.trim()) { push("Isi nama pejabat penandatangan.", "error"); return; }
    setBusy(true);
    try {
      const sb = getSupabase()!;
      // Penetapan ATOMIK melalui RPC: keputusan + rincian + sinkronisasi status
      // dalam satu transaksi (rollback otomatis bila ada bagian yang gagal).
      const { error } = await sb.rpc("record_penetapan", {
        p_application_id: modal.id,
        p_effective_date: effectiveDate || null,
        p_approved_by_name: signatoryName,
        p_approved_by_position: signatoryPosition || "Kepala Puskesmas",
        p_notes: notes || null,
        p_items: selected.map((i) => ({
          item_id: i.id,
          scope_description: scopes[i.id] || i.description || null,
        })),
      });
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push("Penetapan kewenangan klinis tercatat. Status pengajuan menjadi Disetujui — Operator Dinkes menerbitkan surat penugasan klinis.");
      setModal(null); setPick({}); setScopes({}); setNotes("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (pending === null) return <Spinner label="Memuat daftar penetapan..." />;
  if (noFacility) {
    return <EmptyState title="Fasilitas belum ditetapkan" message="Hubungi Superadmin untuk menautkan akun Anda dengan Puskesmas." />;
  }
  if (penetapanAuthority === "dinkes") {
    return (
      <div>
        <PageHeader title="Penetapan Kewenangan Klinis"
          subtitle="Sesuai kebijakan Dinkes Kutai Kartanegara, pejabat penetap adalah Operator Dinkes (kebijakan 'dinkes')." />
        <EmptyState title="Penetapan dilakukan oleh Operator Dinkes"
          message="Pengajuan unit Anda tetap dapat dipantau pada menu Status Pengajuan. Rincian kewenangan klinis akan tampil pada menu Kewenangan Klinis Unit setelah penetapan tercatat." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Penetapan Kewenangan Klinis"
        subtitle={`Kewenangan penuh pimpinan Puskesmas (Permenkes 13/2025 Ps.178 ayat 5) — berlaku ${validityYears} tahun (Ps.180 ayat 1)`} />

      <div className="rounded-xl border border-teal-700/20 bg-teal-50/60 p-4 text-xs leading-relaxed text-slate-600">
        <b className="text-teal-800">Prosedur resmi:</b> pertimbangkan rekomendasi Tim Ad hoc Kredensial Dinkes,
        lalu tetapkan rincian kewenangan klinis. Setelah penetapan tercatat, surat penugasan klinis wajib diterbitkan
        paling lama <b>{letterDays} hari kerja</b> (Ps.180 ayat 8) oleh Operator Dinkes. Penetapan tidak boleh
        dilakukan tanpa rekomendasi proses yang sah.
      </div>

      {pending.length === 0 ? (
        <EmptyState title="Tidak ada pengajuan menunggu penetapan" message="Pengajuan unit Anda akan muncul di sini setelah rekomendasi asesor disahkan Operator." />
      ) : (
        <div className="space-y-4">
          {pending.map((a) => {
            const canDecide = a.reco?.status === "diajukan" && a.reco.recommendation !== "tidak_setuju";
            return (
            <Card key={a.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-[#0F2E4C]">{a.application_number} — {a.profiles?.full_name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {APPLICATION_TYPE_LABEL[a.type]} • {a.professions?.name ?? "-"} • Assessed: {a.assessed_at ? fmtDate(a.assessed_at) : "-"}
                  </p>
                </div>
                <Button variant="gold" disabled={!canDecide} title={canDecide ? "" : "Menunggu rekomendasi disahkan"}
                  onClick={() => setModal(a)}>
                  <ShieldCheck className="h-4 w-4" /> Tetapkan Kewenangan
                </Button>
              </div>
              {!a.reco && (
                <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
                  Rekomendasi asesor belum tersedia — penetapan terkunci hingga rekomendasi dikirim dan disahkan Operator.
                </p>
              )}
              {a.reco && a.reco.status !== "diajukan" && (
                <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
                  Rekomendasi masih berstatus draft — menunggu pengiriman oleh asesor dan pengesahan Operator.
                </p>
              )}
              {a.reco && a.reco.recommendation === "tidak_setuju" && (
                <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-[11px] text-rose-800">
                  Rekomendasi asesor: <b>TIDAK SETUJU</b> — penetapan tidak dapat dilakukan; koordinasikan penolakan/pembinaan melalui Operator Dinkes.
                </p>
              )}
              {a.reco && a.reco.status === "diajukan" && a.reco.recommendation !== "tidak_setuju" && (
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <p className="flex items-center gap-1.5 font-bold text-[#0F2E4C]">
                    <ClipboardList className="h-3.5 w-3.5 text-teal-700" /> Rekomendasi Tim/Asesor: {" "}
                    <Badge tone="bg-emerald-50 text-emerald-700 border-emerald-200">
                      {a.reco.recommendation.replace(/_/g, " ")}
                    </Badge>
                  </p>
                  <p className="mt-1.5 text-slate-600">{a.reco.recommendation_summary}</p>
                  <p className="mt-1 text-[10px] text-slate-400">{fmtDateTime(a.reco.updated_at)}</p>
                </div>
              )}
            </Card>
            );
          })}
        </div>
      )}

      <Modal open={!!modal} onClose={() => setModal(null)} title="Penetapan Kewenangan Klinis" wide>
        {modal && (
          <div className="space-y-5">
            <div className="rounded-lg bg-slate-50 p-3 text-xs">
              <p><b>{modal.profiles?.full_name}</b> — {modal.professions?.name} • {modal.application_number}</p>
            </div>

            <div>
              <p className="mb-2 text-sm font-bold text-[#0F2E4C]">Rincian Kewenangan Klinis yang Ditetapkan</p>
              <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3">
                {items.filter((i) => !i.profession_id || i.profession_id === modal.profession_id).map((i) => (
                  <div key={i.id} className="rounded-lg border border-slate-100 p-3">
                    <label className="flex items-start gap-2.5">
                      <input type="checkbox" checked={!!pick[i.id]} onChange={(e) => setPick((p) => ({ ...p, [i.id]: e.target.checked }))}
                        className="mt-0.5 h-4 w-4 accent-teal-700" />
                      <span>
                        <span className="text-sm font-semibold text-slate-800">{i.name}</span>
                        <span className="ml-2 text-[10px] text-slate-400">{i.code} • {i.category}</span>
                        {i.description && <span className="block text-xs text-slate-500">{i.description}</span>}
                      </span>
                    </label>
                    {pick[i.id] && (
                      <Input className="mt-2" placeholder="Lingkup/spesifikasi (opsional)" value={scopes[i.id] ?? ""}
                        onChange={(e) => setScopes((s) => ({ ...s, [i.id]: e.target.value }))} />
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nama Pejabat Penandatangan" required hint="Pimpinan Puskesmas / pejabat yang didelegasikan sesuai kebijakan">
                <Input value={signatoryName} onChange={(e) => setSignatoryName(e.target.value)} placeholder="Nama lengkap & gelar" />
              </Field>
              <Field label="Jabatan">
                <Input value={signatoryPosition} onChange={(e) => setSignatoryPosition(e.target.value)} placeholder="Kepala Puskesmas" />
              </Field>
              <Field label="Tanggal Mulai Berlaku" required>
                <Input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
              </Field>
              <Field label="Catatan Penetapan">
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-[60px]" placeholder="Pertimbangan penetapan" />
              </Field>
            </div>

            <p className="text-[11px] text-slate-500">
              Masa berlaku: {validityYears} tahun sejak tanggal mulai (dihitung otomatis). Status pengajuan akan menjadi
              <b> Disetujui</b> setelah penetapan tercatat, kemudian terbitkan surat penugasan klinis pada menu terkait.
            </p>
            <Button className="w-full" variant="gold" loading={busy} onClick={recordDecision}>
              <FileSignature className="h-4 w-4" /> Catat Penetapan Resmi
            </Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
