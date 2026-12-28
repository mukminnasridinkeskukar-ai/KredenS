"use client";
import { useEffect, useState } from "react";
import { History } from "lucide-react";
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
  type: string;
  instrument: string;
  score: string;
  status: string;
  label: string;
  updated: string;
}

export default function AsesorRiwayatPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    if (!user || !envConfigured) { setRows([]); return; }
    const sb = getSupabase()!;
    sb.from("assessor_evaluations").select("*, assessment_instruments(name)").eq("assessor_id", user.id)
      .order("updated_at", { ascending: false })
      .then(async ({ data }) => {
        const evals = (data as AssessorEvaluation[]) ?? [];
        const ids = [...new Set(evals.map((e) => e.application_id))];
        const map: Record<string, CredentialingApplication> = {};
        if (ids.length) {
          const { data: appData } = await sb.from("credentialing_applications").select(APP_SELECT).in("id", ids);
          for (const a of (appData as CredentialingApplication[]) ?? []) map[a.id] = a;
        }
        setRows(evals.map((e) => {
          const app = map[e.application_id];
          return {
            id: e.id,
            number: app?.application_number ?? "-",
            name: app?.profiles?.full_name ?? "-",
            type: app ? APPLICATION_TYPE_LABEL[app.type] : "-",
            instrument: e.assessment_instruments?.name ?? "-",
            score: e.total_score !== null && e.total_score !== undefined ? String(e.total_score) : "-",
            status: e.status,
            label: EVALUATION_STATUS_LABEL[e.status],
            updated: e.updated_at,
          };
        }));
      });
  }, [user]);

  if (rows === null) return <Spinner label="Memuat riwayat..." />;

  return (
    <div>
      <PageHeader title="Riwayat Penilaian" subtitle="Seluruh penilaian yang pernah Anda lakukan beserta status dan skor" />
      <DataTable<Row>
        columns={[
          { key: "number", header: "No. Pengajuan", sortValue: (r) => r.number },
          { key: "name", header: "Asesi", sortValue: (r) => r.name },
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
        searchKeys={["number", "name", "instrument"]}
        emptyMessage="Belum ada riwayat penilaian."
      />
    </div>
  );
}
