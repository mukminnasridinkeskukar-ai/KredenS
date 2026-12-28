"use client";
import { useCallback, useEffect, useState } from "react";
import { PageHeader, Badge, Spinner, EmptyState } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { fetchMyFacility } from "@/lib/queries";
import type { AppointmentLetter, Profile } from "@/lib/types";
import { fmtDate } from "@/lib/utils";

interface Row {
  id: string;
  number: string;
  user: string;
  issued: string;
  effective: string;
  expiry: string;
  status: string;
}

export default function KepalaPuskesmasSuratPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [noFacility, setNoFacility] = useState(false);

  const load = useCallback(async () => {
    if (!user || !envConfigured) { setRows([]); return; }
    const sb = getSupabase()!;
    const fid = await fetchMyFacility(sb, user.id);
    if (!fid) { setNoFacility(true); setRows([]); return; }
    const { data: staff } = await sb.from("profiles").select("id, full_name").eq("facility_id", fid);
    const ids = ((staff as Profile[]) ?? []).map((p) => p.id);
    if (ids.length === 0) { setRows([]); return; }
    const { data } = await sb.from("appointment_letters").select("*").in("user_id", ids)
      .order("created_at", { ascending: false });
    const letters = (data as AppointmentLetter[]) ?? [];
    const nameMap: Record<string, string> = {};
    for (const p of (staff as Profile[]) ?? []) nameMap[p.id] = p.full_name;
    setRows(letters.map((l) => ({
      id: l.id,
      number: l.letter_number,
      user: nameMap[l.user_id] ?? "-",
      issued: l.issued_date,
      effective: l.effective_date ?? "",
      expiry: l.expiry_date ?? "",
      status: l.status,
    })));
  }, [user]);

  useEffect(() => { load(); }, [load]);

  if (rows === null) return <Spinner label="Memuat surat penugasan..." />;
  if (noFacility) return <EmptyState title="Fasilitas belum ditetapkan" message="Hubungi Superadmin." />;

  return (
    <div>
      <PageHeader title="Surat Penugasan Unit" subtitle="Surat penugasan klinis tenaga di Puskesmas Anda" />
      <DataTable<Row>
        columns={[
          { key: "number", header: "Nomor Surat", sortValue: (r) => r.number },
          { key: "user", header: "Tenaga Kesehatan", sortValue: (r) => r.user },
          { key: "issued", header: "Diterbitkan", sortValue: (r) => r.issued, render: (r) => fmtDate(r.issued) },
          { key: "effective", header: "Berlaku", render: (r) => `${fmtDate(r.effective)} — ${fmtDate(r.expiry)}` },
          { key: "status", header: "Status", render: (r) => (
            <Badge tone={r.status === "diterbitkan" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : r.status === "berakhir" ? "bg-slate-100 text-slate-600 border-slate-200" : "bg-rose-50 text-rose-700 border-rose-200"}>
              {r.status === "diterbitkan" ? "Diterbitkan" : r.status === "dicabut" ? "Dicabut" : "Berakhir"}
            </Badge>
          ) },
        ]}
        rows={rows}
        searchKeys={["number", "user"]}
        emptyMessage="Belum ada surat penugasan di unit Anda."
      />
    </div>
  );
}
