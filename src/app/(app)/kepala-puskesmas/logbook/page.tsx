"use client";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import { PageHeader, Badge, Button, Modal, Field, Textarea, useToast, Spinner, EmptyState } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { useAuth } from "@/lib/auth";
import { getSupabase, dbErrorMessage, envConfigured } from "@/lib/supabase";
import { LOGBOOK_STATUS_LABEL, LOGBOOK_STATUS_TONE } from "@/lib/constants";
import { fetchMyFacility } from "@/lib/queries";
import type { ClinicalAuthorityItem, Logbook, Profile } from "@/lib/types";
import { fmtDate, fmtDateTime } from "@/lib/utils";

interface Row {
  log: Logbook;
  id: string;
  user: string;
  item: string;
  title: string;
  date: string;
  qty: number;
  status: string;
  label: string;
}

export default function KepalaPuskesmasLogbookPage() {
  const { user } = useAuth();
  const { push } = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [noFacility, setNoFacility] = useState(false);
  const [verify, setVerify] = useState<{ row: Row; action: string } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user || !envConfigured) { setRows([]); return; }
    const sb = getSupabase()!;
    const fid = await fetchMyFacility(sb, user.id);
    if (!fid) { setNoFacility(true); setRows([]); return; }
    const { data: staff } = await sb.from("profiles").select("id, full_name").eq("facility_id", fid);
    const ids = ((staff as Profile[]) ?? []).map((p) => p.id);
    if (ids.length === 0) { setRows([]); return; }
    const { data } = await sb.from("logbooks").select(`
      *, clinical_authority_details(clinical_authority_items(*))
    `).in("user_id", ids).order("activity_date", { ascending: false }).limit(300);
    const logs = (data as Logbook[]) ?? [];
    const nameMap: Record<string, string> = {};
    for (const p of (staff as Profile[]) ?? []) nameMap[p.id] = p.full_name;
    setRows(logs.map((l) => {
      const item = (l as unknown as { clinical_authority_details?: { clinical_authority_items?: ClinicalAuthorityItem } })
        ?.clinical_authority_details?.clinical_authority_items;
      return {
        log: l, id: l.id,
        user: nameMap[l.user_id] ?? "-",
        item: item?.name ?? "-",
        title: l.activity_title,
        date: l.activity_date,
        qty: l.quantity,
        status: l.status,
        label: LOGBOOK_STATUS_LABEL[l.status],
      };
    }));
  }, [user]);

  useEffect(() => { load(); }, [load]);

  async function doVerify() {
    if (!verify) return;
    // Catatan wajib untuk revisi/tolak — disampaikan ke asesi
    if (verify.action !== "verifikasi" && !note.trim()) {
      push("Catatan wajib diisi untuk revisi/penolakan.", "error"); return;
    }
    setBusy(true);
    try {
      const sb = getSupabase()!;
      const newStatus = verify.action === "verifikasi" ? "terverifikasi" : verify.action === "revisi" ? "revisi" : "ditolak";
      // Perbarui status logbook DULU (insert jejak verifikasi berikutnya) —
      // bila gagal, tidak ada jejak yatim; retry aman tanpa duplikasi.
      const { error: upErr } = await sb.from("logbooks").update({
        status: newStatus, verified_by: user!.id, verified_at: new Date().toISOString(), verification_note: note || null,
      }).eq("id", verify.row.id);
      if (upErr) { push(dbErrorMessage(upErr), "error"); return; }
      const { error } = await sb.from("logbook_verifications").insert({
        logbook_id: verify.row.id, verifier_id: user!.id,
        action: verify.action, note: note || null,
      });
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push("Verifikasi logbook tercatat. Asesi menerima notifikasi.");
      setVerify(null); setNote("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (rows === null) return <Spinner label="Memuat logbook unit..." />;
  if (noFacility) return <EmptyState title="Fasilitas belum ditetapkan" message="Hubungi Superadmin." />;

  return (
    <div>
      <PageHeader title="Logbook Unit" subtitle="Pemantauan dan verifikasi logbook kewenangan klinis tenaga di unit Anda" />
      <DataTable<Row>
        columns={[
          { key: "user", header: "Tenaga", sortValue: (r) => r.user },
          { key: "item", header: "Kewenangan" },
          { key: "title", header: "Kegiatan" },
          { key: "date", header: "Tanggal", sortValue: (r) => r.date, render: (r) => fmtDate(r.date) },
          { key: "qty", header: "Jml", sortValue: (r) => r.qty },
          { key: "label", header: "Status", render: (r) => <Badge tone={LOGBOOK_STATUS_TONE[r.status]}>{r.label}</Badge> },
          { key: "aksi", header: "Verifikasi", render: (r) => r.status === "dikirim" ? (
            <div className="flex gap-1">
              <Button size="sm" variant="outline" title="Verifikasi" onClick={() => { setVerify({ row: r, action: "verifikasi" }); setNote(""); }}>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              </Button>
              <Button size="sm" variant="ghost" title="Minta revisi" onClick={() => { setVerify({ row: r, action: "revisi" }); setNote(""); }}>
                <AlertTriangle className="h-3.5 w-3.5 text-orange-500" />
              </Button>
              <Button size="sm" variant="ghost" title="Tolak" onClick={() => { setVerify({ row: r, action: "tolak" }); setNote(""); }}>
                <XCircle className="h-3.5 w-3.5 text-rose-500" />
              </Button>
            </div>
          ) : <span className="text-xs text-slate-400">-</span> },
        ]}
        rows={rows}
        searchKeys={["user", "item", "title"]}
        emptyMessage="Belum ada logbook di unit Anda."
      />

      <Modal open={!!verify} onClose={() => setVerify(null)} title="Verifikasi Logbook">
        <p className="mb-3 text-sm text-slate-600">
          {verify?.row.user} — <b>{verify?.row.title}</b> ({fmtDate(verify?.row.date)})
        </p>
        <Field label="Tindakan">
          <p className="text-sm font-bold text-[#0F2E4C]">
            {verify?.action === "verifikasi" ? "Verifikasi (disetujui)" : verify?.action === "revisi" ? "Minta Revisi" : "Tolak"}
          </p>
        </Field>
        <Field label="Catatan" hint="Wajib untuk revisi/tolak — dikirim ke asesi">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Button className="mt-4 w-full" loading={busy} onClick={doVerify}>Simpan Verifikasi</Button>
      </Modal>
    </div>
  );
}
