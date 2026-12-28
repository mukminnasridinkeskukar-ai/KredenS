"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, Eye } from "lucide-react";
import { PageHeader, Badge, Button, Spinner } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { APP_SELECT } from "@/lib/queries";
import type { AssessorAssignment, CredentialingApplication } from "@/lib/types";
import { fmtDate } from "@/lib/utils";

interface Row {
  id: string;
  number: string;
  name: string;
  type: string;
  profession: string;
  status: string;
  statusLabel: string;
  due: string;
  facility: string;
}

export default function AsesorPenugasanPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !envConfigured) { setRows([]); return; }
    const sb = getSupabase()!;
    sb.from("assessor_assignments").select("*").eq("assessor_id", user.id).eq("is_active", true)
      .order("assigned_at", { ascending: false })
      .then(async ({ data, error }) => {
        if (error) { setErrorMsg(error.message); }
        const assigns = (data as AssessorAssignment[]) ?? [];
        const ids = assigns.map((a) => a.application_id);
        const map: Record<string, CredentialingApplication> = {};
        if (ids.length) {
          const { data: appData } = await sb.from("credentialing_applications").select(APP_SELECT).in("id", ids);
          for (const a of (appData as CredentialingApplication[]) ?? []) map[a.id] = a;
        }
        setRows(assigns.map((a) => {
          const app = map[a.application_id];
          return {
            id: a.id,
            number: app?.application_number ?? "-",
            name: app?.profiles?.full_name ?? "-",
            type: app ? APPLICATION_TYPE_LABEL[app.type] : "-",
            profession: app?.professions?.name ?? "-",
            status: app?.status ?? "-",
            statusLabel: app ? APPLICATION_STATUS_LABEL[app.status] : "-",
            due: a.due_date ?? "",
            facility: app?.facilities?.name ?? "-",
          };
        }));
      });
  }, [user]);

  if (rows === null) return <Spinner label="Memuat penugasan..." />;

  return (
    <div>
      <PageHeader title="Penugasan Penilaian" subtitle="Daftar Asesi yang ditugaskan kepada Anda — hanya penugasan yang aktif yang dapat diakses" />
      {errorMsg && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          Gagal memuat data: {errorMsg} — periksa koneksi lalu muat ulang halaman.
        </div>
      )}
      <DataTable<Row>
        columns={[
          { key: "number", header: "No. Pengajuan", sortValue: (r) => r.number },
          { key: "name", header: "Asesi", sortValue: (r) => r.name },
          { key: "type", header: "Jenis" },
          { key: "profession", header: "Profesi" },
          { key: "facility", header: "Fasilitas" },
          { key: "due", header: "Batas Waktu", sortValue: (r) => r.due, render: (r) => r.due ? fmtDate(r.due) : "-" },
          { key: "statusLabel", header: "Status", render: (r) => <Badge tone={APPLICATION_STATUS_TONE[r.status as keyof typeof APPLICATION_STATUS_TONE] ?? "bg-slate-100 text-slate-700 border-slate-200"}>{r.statusLabel}</Badge> },
          {
            key: "aksi", header: "Aksi",
            render: (r) => (
              <Link href={`/asesor/penugasan/nilai?assignment=${r.id}`}>
                <Button size="sm" variant="outline"><Eye className="h-3 w-3" /> Nilai</Button>
              </Link>
            ),
          },
        ]}
        rows={rows}
        searchKeys={["number", "name", "profession", "facility"]}
        emptyMessage="Belum ada penugasan penilaian aktif."
      />
    </div>
  );
}
