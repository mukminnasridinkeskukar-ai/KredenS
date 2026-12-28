"use client";
import { useEffect, useState } from "react";
import { Users, Mail, Phone, Briefcase } from "lucide-react";
import { PageHeader, Badge, Spinner, EmptyState } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { fetchMyFacility } from "@/lib/queries";
import type { Facility, Profile, ProfessionalLicense } from "@/lib/types";
import { fmtDate } from "@/lib/utils";

interface Row {
  id: string;
  name: string;
  username: string;
  nik: string;
  employment: string;
  str: string;
  status: string;
}

export default function KepalaPuskesmasTenagaPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [facility, setFacility] = useState<Facility | null>(null);
  const [noFacility, setNoFacility] = useState(false);

  useEffect(() => {
    if (!user || !envConfigured) { setRows([]); return; }
    const sb = getSupabase()!;
    (async () => {
      const fid = await fetchMyFacility(sb, user.id);
      if (!fid) { setNoFacility(true); setRows([]); return; }
      const { data: f } = await sb.from("facilities").select("*").eq("id", fid).maybeSingle();
      setFacility((f as Facility) ?? null);
      const { data: staff } = await sb.from("profiles").select("*").eq("facility_id", fid).order("full_name");
      const profiles = (staff as Profile[]) ?? [];
      // Guard: tanpa guard, .in([]) meminta seluruh tabel (PostgREST menolak/malakis)
      const strMap: Record<string, ProfessionalLicense> = {};
      if (profiles.length) {
        const { data: lic } = await sb.from("professional_licenses").select("*").in("user_id", profiles.map((p) => p.id)).eq("license_type", "str").order("created_at", { ascending: false });
        for (const l of (lic as ProfessionalLicense[]) ?? []) if (!strMap[l.user_id]) strMap[l.user_id] = l;
      }
      setRows(profiles.map((p) => ({
        id: p.id,
        name: p.full_name,
        username: p.username,
        nik: p.nik ?? "-",
        employment: p.employment_status ?? "-",
        str: strMap[p.id]?.license_number ?? "-",
        status: p.status,
      })));
    })();
  }, [user]);

  if (rows === null) return <Spinner label="Memuat daftar tenaga..." />;
  if (noFacility) return <EmptyState title="Fasilitas belum ditetapkan" message="Hubungi Superadmin." />;

  return (
    <div>
      <PageHeader title="Tenaga Medis & Tenaga Kesehatan Unit"
        subtitle={facility ? `${facility.name} — Kec. ${facility.sub_district ?? "-"}` : ""} />
      <div className="mb-4 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5"><Users className="h-3.5 w-3.5 text-teal-600" /> Total: {rows.length} tenaga</span>
        {facility?.phone && <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-teal-600" /> {facility.phone}</span>}
        {facility?.address && <span className="inline-flex items-center gap-1.5"><Briefcase className="h-3.5 w-3.5 text-teal-600" /> {facility.address}</span>}
      </div>
      <DataTable<Row>
        columns={[
          { key: "name", header: "Nama", sortValue: (r) => r.name },
          { key: "username", header: "Username" },
          { key: "nik", header: "NIK" },
          { key: "employment", header: "Status Kepegawaian" },
          { key: "str", header: "Nomor STR" },
          { key: "status", header: "Status", render: (r) => (
            <Badge tone={r.status === "aktif" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-100 text-slate-600 border-slate-200"}>{r.status}</Badge>
          ) },
        ]}
        rows={rows}
        searchKeys={["name", "username", "nik"]}
        emptyMessage="Belum ada tenaga kesehatan terdaftar pada unit Anda."
      />
    </div>
  );
}
