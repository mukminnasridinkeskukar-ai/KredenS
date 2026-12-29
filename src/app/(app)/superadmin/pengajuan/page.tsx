"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Eye, ShieldCheck, Download, FileSpreadsheet, Printer } from "lucide-react";
import { PageHeader, Badge, Button, Modal, Field, Select, Textarea, useToast, Spinner } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { getSupabase, dbErrorMessage } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { APP_SELECT_LIGHT, APP_SELECT, fetchApplications } from "@/lib/queries";
import type { CredentialingApplication } from "@/lib/types";
import { fmtDate, downloadCsv, exportExcel, exportFilename, printTable } from "@/lib/utils";

interface Row {
  id: string;
  number: string;
  name: string;
  type: string;
  profession: string;
  facility: string;
  status: string;
  statusLabel: string;
  submitted: string;
  teamCount?: number;
}

export default function SuperadminPengajuanPage() {
  const { push } = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [apps, setApps] = useState<CredentialingApplication[]>([]);
  const [override, setOverride] = useState<CredentialingApplication | null>(null);
  const [newStatus, setNewStatus] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const sb = getSupabase()!;
    const [listRes, teamRes] = await Promise.all([
      fetchApplications(sb, { select: APP_SELECT_LIGHT, limit: 1000 }),
      sb.rpc("assessor_team_counts"),
    ]);
    const team = (teamRes.data as Record<string, number>) ?? {};
    const list = (listRes as unknown as CredentialingApplication[]) ?? [];
    setApps(list);
    setRows(list.map((a) => ({
      id: a.id,
      number: a.application_number,
      name: a.profiles?.full_name ?? "-",
      type: APPLICATION_TYPE_LABEL[a.type],
      profession: a.professions?.name ?? "-",
      facility: a.facilities?.name ?? "-",
      status: a.status,
      statusLabel: APPLICATION_STATUS_LABEL[a.status],
      submitted: a.submitted_at ?? "",
      teamCount: team[a.id] ?? 0,
    })));
  }, []);

  useEffect(() => { load(); }, [load]);

  const allStatuses = useMemo(() => Object.entries(APPLICATION_STATUS_LABEL), []);

  async function applyOverride() {
    if (!override || !newStatus) return;
    if (newStatus === "ditolak" && !note.trim()) {
      push("Penolakan wajib disertai alasan.", "error"); return;
    }
    setBusy(true);
    try {
      const sb = getSupabase()!;
      const payload: Record<string, unknown> = { status: newStatus };
      if (newStatus === "ditolak") payload.rejection_reason = note;
      if (newStatus !== override.status) {
        payload.current_stage = APPLICATION_STATUS_LABEL[newStatus as keyof typeof APPLICATION_STATUS_LABEL];
      }
      const { error } = await sb.from("credentialing_applications").update(payload).eq("id", override.id);
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push("Status diperbarui (Superadmin bypass — seluruh perubahan tercatat pada audit log).");
      setOverride(null); setNewStatus(""); setNote("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  function exportRows(): { headers: string[]; rows: string[][] } {
    const list = rows ?? [];
    return {
      headers: ["No. Pengajuan", "Asesi", "Jenis", "Profesi", "Fasilitas", "Status", "Dikirim"],
      rows: list.map((r) => [r.number, r.name, r.type, r.profession, r.facility, r.statusLabel, fmtDate(r.submitted)]),
    };
  }
  function doExportCsv() {
    const { headers, rows: rr } = exportRows();
    downloadCsv(exportFilename("pengajuan-kredensial", "csv"), headers, rr);
    push(`Export CSV: ${rr.length} baris.`);
  }
  function doExportExcel() {
    const { headers, rows: rr } = exportRows();
    exportExcel(exportFilename("pengajuan-kredensial", "xls"), "Pengajuan Kredensial", headers, rr);
    push(`Export Excel: ${rr.length} baris.`);
  }
  function doPrint() {
    const { headers, rows: rr } = exportRows();
    const okp = printTable({ title: "Daftar Pengajuan Kredensial", subtitle: "Seluruh sistem — KREDENS Kukar", headers, rows: rr, landscape: true });
    if (!okp) push("Popup diblokir browser — izinkan popup untuk mencetak.", "error");
  }

  if (rows === null) return <Spinner label="Memuat seluruh pengajuan..." />;

  return (
    <div className="space-y-5">
      <PageHeader title="Pengajuan Kredensial (Seluruh Sistem)"
        subtitle="Monitoring seluruh pengajuan fasilitas — perubahan status melewati guard alur dan tercatat di audit log"
        actions={
          <>
            <Button variant="outline" onClick={doExportCsv}><Download className="h-4 w-4" /> CSV</Button>
            <Button variant="outline" onClick={doExportExcel}><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
            <Button variant="outline" onClick={doPrint}><Printer className="h-4 w-4" /> Cetak</Button>
          </>
        } />

      <DataTable<Row>
        columns={[
          { key: "number", header: "No. Pengajuan", sortValue: (r) => r.number },
          { key: "name", header: "Asesi", sortValue: (r) => r.name },
          { key: "type", header: "Jenis" },
          { key: "profession", header: "Profesi" },
          { key: "facility", header: "Fasilitas" },
          { key: "submitted", header: "Diajukan", sortValue: (r) => r.submitted, render: (r) => r.submitted ? fmtDate(r.submitted) : "-" },
          { key: "team", header: "Tim Asesor", render: (r) => (
            <Badge tone={(r.teamCount ?? 0) >= 3 ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}>
              {(r.teamCount ?? 0) >= 3 ? "Penugasan Lengkap" : `Belum Lengkap (${r.teamCount ?? 0}/3)`}
            </Badge>
          ) },
          { key: "statusLabel", header: "Status", render: (r) => <Badge tone={APPLICATION_STATUS_TONE[r.status as keyof typeof APPLICATION_STATUS_TONE] ?? "bg-slate-100 text-slate-700 border-slate-200"}>{r.statusLabel}</Badge> },
          { key: "aksi", header: "Aksi", render: (r) => (
            <div className="flex gap-1">
              <Link href={`/asesi/pengajuan/detail?id=${r.id}`}>
                <Button size="sm" variant="outline" title="Lihat detail"><Eye className="h-3 w-3" /></Button>
              </Link>
              <Button size="sm" variant="ghost" title="Ubah status (bypass)"
                onClick={() => { setOverride(apps.find((a) => a.id === r.id) ?? null); setNewStatus(""); setNote(""); }}>
                <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
              </Button>
            </div>
          ) },
        ]}
        rows={rows}
        searchKeys={["number", "name", "profession", "facility"]}
      />

      <Modal open={!!override} onClose={() => setOverride(null)} title="Ubah Status Pengajuan (Superadmin)">
        <Field label="Status Baru" required>
          <Select value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
            {allStatuses.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        <Field label="Catatan / Alasan" hint="Wajib bila status ditolak">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <p className="mt-3 rounded-lg bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-800">
          Perubahan status oleh Superadmin mengabaikan guard transisi namun tetap dicatat lengkap pada audit log
          (pengguna, waktu, perubahan). Gunakan hanya untuk koreksi administratif yang sah.
        </p>
        <Button className="mt-4 w-full" loading={busy} onClick={applyOverride}>Terapkan</Button>
      </Modal>
    </div>
  );
}
