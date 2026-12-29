"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye } from "lucide-react";
import { PageHeader, Badge, Button, Spinner } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { fetchApplications, APP_SELECT_LIGHT } from "@/lib/queries";
import type { CredentialingApplication } from "@/lib/types";
import { fmtDate } from "@/lib/utils";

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

export default function OperatorPengajuanPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    if (!user || !envConfigured) { setRows([]); return; }
    const run = async () => {
    const sb = getSupabase()!;
    const [appsRes, teamRes] = await Promise.all([
      fetchApplications(sb, { select: APP_SELECT_LIGHT }),
      sb.rpc("assessor_team_counts"),
    ]);
    const team = (teamRes.data as Record<string, number>) ?? {};
    const apps = (appsRes as unknown as CredentialingApplication[]) ?? [];
    setRows(apps.map((a) => ({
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
    };
    void run();
  }, [user]);

  if (rows === null) return <Spinner label="Memuat pengajuan..." />;

  return (
    <div>
      <PageHeader title="Pengajuan Kredensial" subtitle="Pemeriksaan administrasi, verifikasi dokumen, dan tindak lanjut sesuai kewenangan" />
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
            <Link href={`/operator/pengajuan/detail?id=${r.id}`}>
              <Button size="sm" variant="outline"><Eye className="h-3 w-3" /> Buka</Button>
            </Link>
          ) },
        ]}
        rows={rows}
        searchKeys={["number", "name", "profession", "facility"]}
        emptyMessage="Tidak ada pengajuan dalam kewenangan Anda."
      />
    </div>
  );
}
