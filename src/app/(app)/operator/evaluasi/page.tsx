"use client";
import { useEffect, useState } from "react";
import { ClipboardList } from "lucide-react";
import { PageHeader, Badge, Spinner } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { EVALUATION_STATUS_LABEL, APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { APP_SELECT } from "@/lib/queries";
import type { AssessorEvaluation, CredentialingApplication } from "@/lib/types";
import { fmtDateTime } from "@/lib/utils";

interface Row {
  id: string;
  number: string;
  name: string;
  asesor: string;
  instrument: string;
  score: string;
  label: string;
  status: string;
  updated: string;
}

export default function OperatorEvaluasiPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !envConfigured) { setRows([]); return; }
    const sb = getSupabase()!;
    sb.from("assessor_evaluations").select(`
      *, assessment_instruments(name),
      profiles:profiles!assessor_evaluations_assessor_id_fkey(id, full_name)
    `).order("updated_at", { ascending: false }).limit(300)
      .then(async ({ data, error }) => {
        if (error) { setRows([]); setErrorMsg(error.message); return; }
        const evals = (data as AssessorEvaluation[]) ?? [];
        const ids = [...new Set(evals.map((e) => e.application_id))];
        const map: Record<string, CredentialingApplication> = {};
        if (ids.length) {
          const { data: appData } = await sb.from("credentialing_applications").select(APP_SELECT).in("id", ids);
          for (const a of (appData as CredentialingApplication[]) ?? []) map[a.id] = a;
        }
        setRows(evals.map((e) => ({
          id: e.id,
          number: map[e.application_id]?.application_number ?? "-",
          name: map[e.application_id]?.profiles?.full_name ?? "-",
          asesor: e.profiles?.full_name ?? "-",
          instrument: e.assessment_instruments?.name ?? "-",
          score: e.total_score !== null && e.total_score !== undefined ? String(e.total_score) : "-",
          label: EVALUATION_STATUS_LABEL[e.status],
          status: e.status,
          updated: e.updated_at,
        })));
      });
  }, [user]);

  if (rows === null) return <Spinner label="Memuat hasil penilaian..." />;

  return (
    <div>
      <PageHeader title="Hasil Penilaian Asesor" subtitle="Pemantauan hasil penilaian — read-only; koreksi melalui prosedur otorisasi pada halaman pengajuan" />
      {errorMsg && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          Gagal memuat data: {errorMsg} — periksa koneksi lalu muat ulang halaman.
        </div>
      )}
      <DataTable<Row>
        columns={[
          { key: "number", header: "No. Pengajuan", sortValue: (r) => r.number },
          { key: "name", header: "Asesi" },
          { key: "asesor", header: "Asesor" },
          { key: "instrument", header: "Instrumen" },
          { key: "score", header: "Skor", sortValue: (r) => (r.score === "-" ? -1 : Number(r.score)) },
          { key: "updated", header: "Diperbarui", sortValue: (r) => r.updated, render: (r) => fmtDateTime(r.updated) },
          { key: "label", header: "Status", render: (r) => (
            <Badge tone={r.status === "dikirim" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : r.status === "dikoreksi" ? "bg-orange-50 text-orange-700 border-orange-200" : "bg-slate-100 text-slate-600 border-slate-200"}>
              {r.label}
            </Badge>
          ) },
        ]}
        rows={rows}
        searchKeys={["number", "name", "asesor", "instrument"]}
        emptyMessage="Belum ada hasil penilaian dalam kewenangan Anda."
      />
    </div>
  );
}
