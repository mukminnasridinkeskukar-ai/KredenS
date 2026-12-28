"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, Plus, Send, Eye } from "lucide-react";
import { PageHeader, Card, Badge, Button, Modal, Field, Input, Select, Textarea, useToast, Spinner, EmptyState, StatCard } from "@/components/ui";
import { FileUpload, openPrivateDocument } from "@/components/FileUpload";
import { useAuth } from "@/lib/auth";
import { getSupabase, dbErrorMessage, envConfigured } from "@/lib/supabase";
import { LOGBOOK_STATUS_LABEL, LOGBOOK_STATUS_TONE } from "@/lib/constants";
import type { ClinicalAuthorityDetail, ClinicalAuthorityItem, Logbook, LogbookVerification } from "@/lib/types";
import { fmtDate, fmtDateTime } from "@/lib/utils";

export default function AsesiLogbookPage() {
  const { user } = useAuth();
  const { push } = useToast();
  const [logs, setLogs] = useState<Logbook[] | null>(null);
  const [authorities, setAuthorities] = useState<ClinicalAuthorityDetail[]>([]);
  const [modal, setModal] = useState(false);
  const [verifyModal, setVerifyModal] = useState<Logbook | null>(null);
  const [verifs, setVerifs] = useState<LogbookVerification[]>([]);
  const [busy, setBusy] = useState(false);
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const [form, setForm] = useState({ authority: "", date: "", title: "", qty: "1", desc: "" });
  const [evidencePath, setEvidencePath] = useState<string | null>(null);
  const [totalRows, setTotalRows] = useState<number | null>(null);
  const PAGE_SIZE = 200;

  const load = useCallback(async () => {
    if (!user || !envConfigured) { setLogs([]); return; }
    const sb = getSupabase()!;
    // Hitung total untuk transparansi bila melebihi halaman pertama
    const { count } = await sb.from("logbooks").select("id", { count: "exact", head: true }).eq("user_id", user.id);
    setTotalRows(count ?? 0);
    const { data: l } = await sb.from("logbooks").select(`
      *,
      clinical_authority_details(clinical_authority_items(*))
    `).eq("user_id", user.id).order("activity_date", { ascending: false }).limit(PAGE_SIZE);
    setLogs((l as Logbook[]) ?? []);
    const { data: a } = await sb.from("clinical_authority_details").select(`
      *, clinical_authority_items(*)
    `).eq("user_id", user.id).eq("status", "aktif");
    setAuthorities((a as ClinicalAuthorityDetail[]) ?? []);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const stats = useMemo(() => {
    const l = logs ?? [];
    return {
      total: l.reduce((s, x) => s + (x.quantity ?? 0), 0),
      terverifikasi: l.filter((x) => x.status === "terverifikasi").length,
      menunggu: l.filter((x) => x.status === "dikirim").length,
      revisi: l.filter((x) => ["revisi", "ditolak"].includes(x.status)).length,
    };
  }, [logs]);

  async function submitLog(kirim: boolean) {
    if (!form.authority || !form.date || !form.title) {
      push("Lengkapi kewenangan, tanggal, dan judul kegiatan.", "error"); return;
    }
    setBusy(true);
    try {
      const sb = getSupabase()!;
      const auth = authorities.find((a) => a.id === form.authority);
      const { error } = await sb.from("logbooks").insert({
        user_id: user!.id,
        authority_detail_id: form.authority,
        application_id: auth?.application_id ?? null,
        activity_date: form.date,
        activity_title: form.title,
        quantity: parseInt(form.qty || "1", 10),
        description: form.desc || null,
        evidence_url: evidencePath,
        status: kirim ? "dikirim" : "draft",
        submitted_at: kirim ? new Date().toISOString() : null,
      });
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push(kirim ? "Logbook dikirim untuk verifikasi." : "Logbook disimpan sebagai draft.");
      closeLogModal();
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function submitDraft(l: Logbook) {
    setBusyRow(l.id);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.from("logbooks").update({ status: "dikirim", submitted_at: new Date().toISOString() }).eq("id", l.id);
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push("Logbook dikirim untuk verifikasi.");
      await load();
    } finally {
      setBusyRow(null);
    }
  }

  /** Tutup modal isi logbook dengan membersihkan form + lampiran sisa. */
  function closeLogModal() {
    setModal(false);
    setForm({ authority: "", date: "", title: "", qty: "1", desc: "" });
    setEvidencePath(null);
  }

  async function showVerif(l: Logbook) {
    const sb = getSupabase()!;
    const { data } = await sb.from("logbook_verifications").select("*, profiles:profiles!logbook_verifications_verifier_id_fkey(id, full_name)")
      .eq("logbook_id", l.id).order("verified_at", { ascending: false });
    setVerifs((data as LogbookVerification[]) ?? []);
    setVerifyModal(l);
  }

  if (logs === null) return <Spinner label="Memuat logbook..." />;

  return (
    <div className="space-y-5">
      <PageHeader title="Logbook Kewenangan"
        subtitle="Catat aktivitas/tindakan sesuai kewenangan klinis Anda dan kirim untuk verifikasi"
        actions={<Button onClick={() => { setForm((f) => ({ ...f, date: new Date().toISOString().slice(0, 10) })); setModal(true); }}><Plus className="h-4 w-4" /> Isi Logbook</Button>} />

      {authorities.length === 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
          Belum ada kewenangan klinis aktif. Logbook mengisi aktivitas hanya dapat dilakukan pada kewenangan
          yang telah ditetapkan. Setelah pengajuan disetujui, kewenangan klinis akan tampil di menu Rincian Kewenangan Klinis.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Total Tindakan" value={stats.total} icon={<BookOpen className="h-5 w-5" />} tone="teal" />
        <StatCard label="Log Terverifikasi" value={stats.terverifikasi} tone="emerald" />
        <StatCard label="Menunggu Verifikasi" value={stats.menunggu} tone="gold" />
        <StatCard label="Perlu Revisi / Ditolak" value={stats.revisi} tone="rose" />
      </div>

      {logs.length === 0 ? (
        <EmptyState title="Belum ada logbook" message="Catat setiap aktivitas klinis sesuai kewenangan yang ditetapkan."
          action={authorities.length > 0 ? <Button size="sm" onClick={() => setModal(true)}><Plus className="h-3.5 w-3.5" /> Isi Logbook</Button> : undefined} />
      ) : (
        <div className="space-y-2.5">
          {logs.map((l) => {
            const auth = l.clinical_authority_details?.clinical_authority_items;
            return (
              <Card key={l.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-[#0F2E4C]">{l.activity_title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {auth?.name ?? "-"} • {fmtDate(l.activity_date)} • {l.quantity} tindakan
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={LOGBOOK_STATUS_TONE[l.status]}>{LOGBOOK_STATUS_LABEL[l.status]}</Badge>
                    {l.status === "draft" && <Button size="sm" variant="outline" loading={busyRow === l.id} onClick={() => submitDraft(l)}><Send className="h-3 w-3" /> Kirim</Button>}
                    {l.evidence_url && (
                      <Button size="sm" variant="ghost" onClick={() => openPrivateDocument("documents", l.evidence_url!).catch((e) => push(e.message, "error"))} title="Lihat bukti">
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => showVerif(l)} title="Riwayat verifikasi">
                      <BookOpen className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                {l.description && <p className="mt-2 text-xs text-slate-600">{l.description}</p>}
                {l.verification_note && (
                  <p className="mt-2 rounded-lg bg-slate-50 border border-slate-200 p-2 text-[11px] text-slate-600">
                    <b>Catatan verifikator:</b> {l.verification_note} — {fmtDateTime(l.verified_at)}
                  </p>
                )}
              </Card>
            );
          })}
          {totalRows !== null && totalRows > PAGE_SIZE && (
            <p className="pt-1 text-center text-[11px] text-slate-400">
              Menampilkan {PAGE_SIZE} entri terbaru dari total {totalRows} logbook.
            </p>
          )}
        </div>
      )}

      <Modal open={modal} onClose={closeLogModal} title="Isi Logbook Kewenangan" wide>
        <div className="space-y-4">
          <Field label="Kewenangan Klinis" required>
            <Select value={form.authority} onChange={(e) => setForm((f) => ({ ...f, authority: e.target.value }))}>
              <option value="">- Pilih Kewenangan Aktif -</option>
              {authorities.map((a) => (
                <option key={a.id} value={a.id}>{a.clinical_authority_items?.name}</option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Tanggal Pelaksanaan" required>
              <Input type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
            </Field>
            <Field label="Jumlah Tindakan" required>
              <Input type="number" min="1" value={form.qty} onChange={(e) => setForm((f) => ({ ...f, qty: e.target.value }))} />
            </Field>
            <Field label="Judul Kegiatan" required>
              <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="cth: Asuhan keperawatan pasien HT" />
            </Field>
          </div>
          <Field label="Keterangan Kegiatan">
            <Textarea value={form.desc} onChange={(e) => setForm((f) => ({ ...f, desc: e.target.value }))}
              placeholder="Uraian singkat kegiatan, hasil, dan tindak lanjut" />
          </Field>
          <Field label="Bukti Pendukung" hint="Bila dipersyaratkan — PDF/Gambar maks 10 MB">
            <FileUpload folder={`${user!.id}/logbook`} onUploaded={async (res) => { setEvidencePath(res.path); push("Bukti terunggah."); }} />
          </Field>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => submitLog(false)} loading={busy}>Simpan Draft</Button>
            <Button onClick={() => submitLog(true)} loading={busy}><Send className="h-4 w-4" /> Kirim untuk Verifikasi</Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!verifyModal} onClose={() => setVerifyModal(null)} title="Riwayat Verifikasi Logbook">
        {verifs.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada verifikasi.</p>
        ) : (
          <div className="space-y-2.5">
            {verifs.map((v) => (
              <div key={v.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-[#0F2E4C]">{v.profiles?.full_name}</p>
                  <Badge tone={v.action === "verifikasi" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : v.action === "revisi" ? "bg-orange-50 text-orange-700 border-orange-200" : "bg-rose-50 text-rose-700 border-rose-200"}>
                    {v.action.toUpperCase()}
                  </Badge>
                </div>
                <p className="mt-1 text-slate-600">{v.note ?? "-"}</p>
                <p className="mt-1 text-[10px] text-slate-400">{fmtDateTime(v.verified_at)}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
