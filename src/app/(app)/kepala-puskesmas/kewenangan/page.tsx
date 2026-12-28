"use client";
import { useCallback, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { PageHeader, Badge, Spinner, EmptyState } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { fetchMyFacility } from "@/lib/queries";
import type { ClinicalAuthorityDetail, ClinicalAuthorityItem, Profile } from "@/lib/types";
import { fmtDate, daysUntil } from "@/lib/utils";

interface Row {
  id: string;
  user: string;
  item: string;
  code: string;
  scope: string;
  status: string;
  start: string;
  end: string;
  days: number | null;
}

export default function KepalaPuskesmasKewenanganPage() {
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
    const { data } = await sb.from("clinical_authority_details").select(`
      *, clinical_authority_items(*)
    `).in("user_id", ids).order("created_at", { ascending: false });
    const details = (data as ClinicalAuthorityDetail[]) ?? [];
    const nameMap: Record<string, string> = {};
    for (const p of (staff as Profile[]) ?? []) nameMap[p.id] = p.full_name;
    setRows(details.map((d) => {
      const item = (d as unknown as { clinical_authority_items?: ClinicalAuthorityItem }).clinical_authority_items;
      return {
        id: d.id,
        user: nameMap[d.user_id] ?? "-",
        item: item?.name ?? "-",
        code: item?.code ?? "-",
        scope: d.scope_description ?? "-",
        status: d.status,
        start: d.start_date ?? "",
        end: d.end_date ?? "",
        days: daysUntil(d.end_date),
      };
    }));
  }, [user]);

  useEffect(() => { load(); }, [load]);

  if (rows === null) return <Spinner label="Memuat kewenangan klinis unit..." />;
  if (noFacility) return <EmptyState title="Fasilitas belum ditetapkan" message="Hubungi Superadmin." />;

  return (
    <div>
      <PageHeader title="Kewenangan Klinis Unit" subtitle="Rincian kewenangan klinis seluruh tenaga di Puskesmas Anda" />
      <DataTable<Row>
        columns={[
          { key: "user", header: "Tenaga Kesehatan", sortValue: (r) => r.user },
          { key: "item", header: "Kewenangan Klinis" },
          { key: "code", header: "Kode" },
          { key: "scope", header: "Lingkup" },
          { key: "start", header: "Mulai", render: (r) => fmtDate(r.start) },
          { key: "end", header: "Berakhir", sortValue: (r) => r.end, render: (r) => fmtDate(r.end) },
          { key: "days", header: "Sisa Waktu", render: (r) => {
            if (r.status !== "aktif" || r.days === null) return <span className="text-xs text-slate-400">-</span>;
            const soon = r.days <= 180; // ± pengingat rekredensial (6 bulan)
            return (
              <span className={soon ? "text-xs font-bold text-orange-600" : "text-xs text-slate-600"}>
                {r.days} hari{soon && r.days > 0 ? " — ajukan rekredensial" : r.days <= 0 ? " — berakhir" : ""}
              </span>
            );
          } },
          { key: "status", header: "Status", render: (r) => (
            <Badge tone={r.status === "aktif" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : r.status === "dicabut" ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-slate-100 text-slate-600 border-slate-200"}>
              {r.status.toUpperCase()}
            </Badge>
          ) },
        ]}
        rows={rows}
        searchKeys={["user", "item", "code"]}
        emptyMessage="Belum ada kewenangan klinis aktif di unit Anda."
      />
    </div>
  );
}
