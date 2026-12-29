"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ShieldCheck, FileSignature, Download, FileSpreadsheet, Printer } from "lucide-react";
import { PageHeader, Badge, Button, Modal, Field, Input, Select, useToast, Spinner } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { getSupabase, dbErrorMessage } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { APP_SELECT_LIGHT, settingNumber } from "@/lib/queries";
import type { CredentialingApplication } from "@/lib/types";
import { fmtDate, downloadCsv, exportExcel, exportFilename, printTable } from "@/lib/utils";

interface LetterRow {
  id: string;
  number: string;
  user: string;
  number2: string;
  issued: string;
  effective: string;
  expiry: string;
  status: string;
}

export default function SuperadminSuratPage() {
  const { push } = useToast();
  const [letters, setLetters] = useState<LetterRow[] | null>(null);
  const [approved, setApproved] = useState<CredentialingApplication[]>([]);
  const [modal, setModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    application_id: "", letter_number: "", issued_date: new Date().toISOString().slice(0, 10),
    effective_date: new Date().toISOString().slice(0, 10), signatory_name: "", signatory_position: "Direktur/Kepala Dinas Kesehatan", practice_location: "",
  });
  const [validityYears, setValidityYears] = useState(5);
  const [letterDays, setLetterDays] = useState(5);

  const load = useCallback(async () => {
    const sb = getSupabase()!;
    const [vy, ld] = await Promise.all([
      settingNumber(sb, "authority_validity_years", 5),
      settingNumber(sb, "letter_issued_days", 5),
    ]);
    setValidityYears(vy);
    setLetterDays(ld);
    const [{ data: l }, { data: appRows }] = await Promise.all([
      sb.from("appointment_letters").select(`
        *, profiles:profiles!appointment_letters_user_id_fkey(id, full_name)
      `).order("created_at", { ascending: false }).limit(500),
      sb.from("credentialing_applications").select(APP_SELECT_LIGHT).in("status", ["disetujui"]).order("updated_at", { ascending: false }),
    ]);
    const rows = (l as unknown as { id: string; letter_number: string; profiles?: { full_name: string }; application_id?: string; issued_date: string; effective_date: string; expiry_date: string; status: string; application_number?: string }[]) ?? [];
    // application numbers
    const appIds = rows.map((r) => r.application_id).filter(Boolean) as string[];
    const numMap: Record<string, string> = {};
    if (appIds.length) {
      const { data: apps2 } = await sb.from("credentialing_applications").select("id, application_number").in("id", appIds);
      for (const a of (apps2 as { id: string; application_number: string }[]) ?? []) numMap[a.id] = a.application_number;
    }
    setLetters(rows.map((r) => ({
      id: r.id,
      number: r.letter_number,
      user: r.profiles?.full_name ?? "-",
      number2: r.application_id ? numMap[r.application_id] ?? "-" : "-",
      issued: r.issued_date,
      effective: r.effective_date ?? "",
      expiry: r.expiry_date ?? "",
      status: r.status,
    })));
    setApproved((appRows as unknown as CredentialingApplication[]) ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function issueLetter() {
    if (!form.application_id || !form.letter_number || !form.signatory_name) {
      push("Lengkapi pengajuan, nomor surat, dan penandatangan.", "error"); return;
    }
    setBusy(true);
    try {
      const sb = getSupabase()!;
      const app = approved.find((a) => a.id === form.application_id);
      // Masa berlaku surat mengikuti kewenangan klinis sesuai setting sistem
      const eff = form.effective_date || form.issued_date;
      const exp = new Date(eff);
      exp.setFullYear(exp.getFullYear() + validityYears);
      // Ambil penetapan aktif terbaru (bila ada) — anti error multi-baris
      const { data: decs } = await sb.from("clinical_authority_decisions").select("id")
        .eq("application_id", form.application_id).eq("status", "diterbitkan")
        .order("decision_date", { ascending: false }).limit(1);
      const dec = (decs as { id: string }[] | null)?.[0] ?? null;
      const { error } = await sb.from("appointment_letters").insert({
        letter_number: form.letter_number,
        user_id: app!.applicant_id,
        application_id: form.application_id,
        decision_id: (dec as { id: string } | null)?.id ?? null,
        letter_type: "surat_penugasan_klinis",
        issued_date: form.issued_date,
        effective_date: eff,
        expiry_date: exp.toISOString().slice(0, 10),
        signatory_name: form.signatory_name,
        signatory_position: form.signatory_position,
        practice_location: form.practice_location || app?.facilities?.name || null,
        status: "diterbitkan",
        issued_by: null,
      });
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push("Surat penugasan klinis diterbitkan. Status pengajuan otomatis menjadi Selesai (tercatat pada audit log).");
      setModal(false);
      setForm({ ...form, application_id: "", letter_number: "" });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function revoke(l: LetterRow) {
    const alasan = window.prompt("Alasan pencabutan surat (tercatat pada kolom revocation_note):");
    if (!alasan?.trim()) return;
    const sb = getSupabase()!;
    const { error } = await sb.from("appointment_letters")
      .update({ status: "dicabut", revocation_note: alasan })
      .eq("id", l.id);
    if (error) { push(dbErrorMessage(error), "error"); return; }
    push("Surat dicabut. Alasan tercatat.");
    await load();
  }

  const stats = useMemo(() => ({
    total: letters?.length ?? 0,
    aktif: letters?.filter((l) => l.status === "diterbitkan").length ?? 0,
    dicabut: letters?.filter((l) => l.status === "dicabut").length ?? 0,
  }), [letters]);

  function exportRows(): { headers: string[]; rows: string[][] } {
    const list = letters ?? [];
    return {
      headers: ["Nomor Surat", "Tenaga Kesehatan", "No. Pengajuan", "Terbit", "Berlaku", "Status"],
      rows: list.map((l) => [l.number, l.user, l.number2, fmtDate(l.issued), `${fmtDate(l.effective)} — ${fmtDate(l.expiry)}`, l.status]),
    };
  }
  function doExportCsv() {
    const { headers, rows: rr } = exportRows();
    downloadCsv(exportFilename("surat-penugasan", "csv"), headers, rr);
    push(`Export CSV: ${rr.length} baris.`);
  }
  function doExportExcel() {
    const { headers, rows: rr } = exportRows();
    exportExcel(exportFilename("surat-penugasan", "xls"), "Surat Penugasan", headers, rr);
    push(`Export Excel: ${rr.length} baris.`);
  }
  function doPrint() {
    const { headers, rows: rr } = exportRows();
    const okp = printTable({ title: "Daftar Surat Penugasan Klinis", subtitle: "KREDENS Kukar", headers, rows: rr, landscape: true });
    if (!okp) push("Popup diblokir browser — izinkan popup untuk mencetak.", "error");
  }

  if (letters === null) return <Spinner label="Memuat surat penugasan..." />;

  return (
    <div className="space-y-5">
      <PageHeader title="Surat Penugasan Klinis"
        subtitle={`Penerbitan dan pengelolaan surat penugasan klinis — wajib terbit paling lama ${letterDays} hari kerja setelah kredensial (Permenkes 13/2025 Ps.180 ayat 8)`}
        actions={
          <>
            <Button variant="outline" onClick={doExportCsv}><Download className="h-4 w-4" /> CSV</Button>
            <Button variant="outline" onClick={doExportExcel}><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
            <Button variant="outline" onClick={doPrint}><Printer className="h-4 w-4" /> Cetak</Button>
            {approved.length > 0 && <Button onClick={() => setModal(true)}><FileSignature className="h-4 w-4" /> Terbitkan Surat</Button>}
          </>
        } />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase text-slate-500">Total Surat</p>
          <p className="text-2xl font-bold text-[#0F2E4C]">{stats.total}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase text-slate-500">Diterbitkan</p>
          <p className="text-2xl font-bold text-emerald-600">{stats.aktif}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase text-slate-500">Dicabut</p>
          <p className="text-2xl font-bold text-rose-600">{stats.dicabut}</p>
        </div>
      </div>

      {approved.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-amber-800">
            <ShieldCheck className="h-4 w-4" /> {approved.length} pengajuan berstatus Disetujui menunggu penerbitan surat
          </p>
        </div>
      )}

      <DataTable<LetterRow>
        columns={[
          { key: "number", header: "Nomor Surat", sortValue: (r) => r.number },
          { key: "user", header: "Tenaga Kesehatan", sortValue: (r) => r.user },
          { key: "number2", header: "No. Pengajuan" },
          { key: "issued", header: "Terbit", sortValue: (r) => r.issued, render: (r) => fmtDate(r.issued) },
          { key: "effective", header: "Berlaku", render: (r) => `${fmtDate(r.effective)} — ${fmtDate(r.expiry)}` },
          { key: "status", header: "Status", render: (r) => (
            <Badge tone={r.status === "diterbitkan" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : r.status === "berakhir" ? "bg-slate-100 text-slate-600 border-slate-200" : "bg-rose-50 text-rose-700 border-rose-200"}>
              {r.status === "diterbitkan" ? "Diterbitkan" : r.status === "dicabut" ? "Dicabut" : "Berakhir"}
            </Badge>
          ) },
          { key: "aksi", header: "Aksi", render: (r) => r.status === "diterbitkan" ? (
            <Button size="sm" variant="ghost" onClick={() => revoke(r)}>Cabut</Button>
          ) : <span className="text-xs text-slate-400">-</span> },
        ]}
        rows={letters}
        searchKeys={["number", "user", "number2"]}
        emptyMessage="Belum ada surat penugasan diterbitkan."
      />

      <Modal open={modal} onClose={() => setModal(false)} title="Terbitkan Surat Penugasan Klinis" wide>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pengajuan (status Disetujui)" required>
            <Select value={form.application_id} onChange={(e) => setForm((f) => ({ ...f, application_id: e.target.value }))}>
              <option value="">- Pilih Pengajuan -</option>
              {approved.map((a) => (
                <option key={a.id} value={a.id}>{a.application_number} — {a.profiles?.full_name} ({a.facilities?.name})</option>
              ))}
            </Select>
          </Field>
          <Field label="Nomor Surat" required>
            <Input value={form.letter_number} onChange={(e) => setForm((f) => ({ ...f, letter_number: e.target.value }))} placeholder="cth: 800/123/SK/2026" />
          </Field>
          <Field label="Tanggal Terbit" required>
            <Input type="date" value={form.issued_date} onChange={(e) => setForm((f) => ({ ...f, issued_date: e.target.value }))} />
          </Field>
          <Field label="Mulai Berlaku" required hint={`Masa berlaku otomatis ${validityYears} tahun sesuai pengaturan sistem (Permenkes 13/2025 Ps.180)`}>
            <Input type="date" value={form.effective_date} onChange={(e) => setForm((f) => ({ ...f, effective_date: e.target.value }))} />
          </Field>
          <Field label="Nama Penandatangan" required>
            <Input value={form.signatory_name} onChange={(e) => setForm((f) => ({ ...f, signatory_name: e.target.value }))} />
          </Field>
          <Field label="Jabatan Penandatangan">
            <Input value={form.signatory_position} onChange={(e) => setForm((f) => ({ ...f, signatory_position: e.target.value }))} />
          </Field>
          <Field label="Tempat Praktik" hint="Kosongkan untuk memakai nama fasilitas asesi">
            <Input value={form.practice_location} onChange={(e) => setForm((f) => ({ ...f, practice_location: e.target.value }))} />
          </Field>
        </div>
        <Button className="mt-5 w-full" loading={busy} onClick={issueLetter}>Terbitkan Surat</Button>
      </Modal>
    </div>
  );
}
