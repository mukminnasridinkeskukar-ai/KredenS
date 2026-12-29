"use client";
import { useCallback, useEffect, useState } from "react";
import { PageHeader, Badge, Spinner, EmptyState } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { APP_SELECT_LIGHT, fetchMyFacility } from "@/lib/queries";
import type { CredentialingApplication } from "@/lib/types";
import { fmtDate } from "@/lib/utils";

interface Row {
  id: string;
  number: string;
  name: string;
  type: string;
  profession: string;
  status: string;
  statusLabel: string;
  submitted: string;
  decided: string;
}

export default function KepalaPuskesmasPengajuanPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [noFacility, setNoFacility] = useState(false);

  const load = useCallback(async () => {
    if (!user || !envConfigured) { setRows([]); return; }
    const sb = getSupabase()!;
    const fid = await fetchMyFacility(sb, user.id);
    if (!fid) { setNoFacility(true); setRows([]); return; }
    const { data } = await sb.from("credentialing_applications").select(APP_SELECT_LIGHT)
      .eq("facility_id", fid).order("updated_at", { ascending: false }).limit(300);
    const apps = (data as unknown as CredentialingApplication[]) ?? [];
    setRows(apps.map((a) => ({
      id: a.id,
      number: a.application_number,
      name: a.profiles?.full_name ?? "-",
      type: APPLICATION_TYPE_LABEL[a.type],
      profession: a.professions?.name ?? "-",
      status: a.status,
      statusLabel: APPLICATION_STATUS_LABEL[a.status],
      submitted: a.submitted_at ?? "",
      decided: a.decided_at ?? "",
    })));
  }, [user]);

  useEffect(() => { load(); }, [load]);

  if (rows === null) return <Spinner label="Memuat status pengajuan..." />;
  if (noFacility) return <EmptyState title="Fasilitas belum ditetapkan" message="Hubungi Superadmin." />;

  return (
    <div>
      <PageHeader title="Status Pengajuan Unit" subtitle="Hasil dan status proses kredensial tenaga di Puskesmas Anda" />
      <DataTable<Row>
        columns={[
          { key: "number", header: "No. Pengajuan", sortValue: (r) => r.number },
          { key: "name", header: "Tenaga Kesehatan", sortValue: (r) => r.name },
          { key: "type", header: "Jenis" },
          { key: "profession", header: "Profesi" },
          { key: "submitted", header: "Diajukan", sortValue: (r) => r.submitted, render: (r) => r.submitted ? fmtDate(r.submitted) : "-" },
          { key: "statusLabel", header: "Status", render: (r) => <Badge tone={APPLICATION_STATUS_TONE[r.status as keyof typeof APPLICATION_STATUS_TONE] ?? "bg-slate-100 text-slate-700 border-slate-200"}>{r.statusLabel}</Badge> },
        ]}
        rows={rows}
        searchKeys={["number", "name", "profession"]}
        emptyMessage="Belum ada pengajuan kredensial di unit Anda."
      />
    </div>
  );
}
