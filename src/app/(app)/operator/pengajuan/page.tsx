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
}

export default function OperatorPengajuanPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    if (!user || !envConfigured) { setRows([]); return; }
    fetchApplications(getSupabase()!, { select: APP_SELECT_LIGHT }).then((apps: CredentialingApplication[]) => {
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
      })));
    }).catch(() => setRows([]));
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
