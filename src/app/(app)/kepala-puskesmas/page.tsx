"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Users, FileText, ShieldCheck, FileSignature, BookOpen, ArrowRight } from "lucide-react";
import { PageHeader, StatCard, Card, Badge, Button, Spinner, EmptyState } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL, LOGBOOK_STATUS_LABEL, LOGBOOK_STATUS_TONE } from "@/lib/constants";
import { APP_SELECT, fetchMyFacility } from "@/lib/queries";
import type { ClinicalAuthorityDetail, CredentialingApplication, Facility, Profile } from "@/lib/types";
import { fmtDate } from "@/lib/utils";

export default function KepalaPuskesmasDashboard() {
  const { user } = useAuth();
  const [facility, setFacility] = useState<Facility | null>(null);
  const [staff, setStaff] = useState<Profile[]>([]);
  const [apps, setApps] = useState<CredentialingApplication[]>([]);
  const [authorities, setAuthorities] = useState<ClinicalAuthorityDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [noFacility, setNoFacility] = useState(false);

  useEffect(() => {
    if (!user || !envConfigured) { setLoading(false); return; }
    const sb = getSupabase()!;
    (async () => {
      const fid = await fetchMyFacility(sb, user.id);
      if (!fid) { setNoFacility(true); setLoading(false); return; }
      const { data: f } = await sb.from("facilities").select("*").eq("id", fid).maybeSingle();
      setFacility((f as Facility) ?? null);
      const [{ data: profiles }, { data: appRows }] = await Promise.all([
        sb.from("profiles").select("*").eq("facility_id", fid).order("full_name"),
        sb.from("credentialing_applications").select(APP_SELECT).eq("facility_id", fid).order("updated_at", { ascending: false }),
      ]);
      // kewenangan klinis seluruh tenaga unit (+ pimpinan sendiri)
      const staffRows = (profiles as Profile[]) ?? [];
      const ids = Array.from(new Set(staffRows.map((p) => p.id).concat(user.id)));
      const { data: unitAuth } = await sb.from("clinical_authority_details").select("*, clinical_authority_items(*)")
        .in("user_id", ids);
      setStaff(staffRows);
      setApps((appRows as CredentialingApplication[]) ?? []);
      setAuthorities((unitAuth as ClinicalAuthorityDetail[]) ?? []);
      setLoading(false);
    })();
  }, [user]);

  // Identitas array stabil — mencegah UnitLogbookPreview memuat ulang setiap render
  const staffIds = useMemo(() => staff.map((s) => s.id), [staff]);

  if (loading) return <Spinner label="Memuat dashboard unit..." />;
  if (noFacility) {
    return <EmptyState title="Fasilitas belum ditetapkan" message="Hubungi Superadmin untuk menautkan akun Anda dengan Puskesmas." />;
  }

  const pendingApproval = apps.filter((a) => a.status === "menunggu_persetujuan");

  return (
    <div className="space-y-6">
      <PageHeader title={`Dashboard — ${facility?.name ?? "Unit"}`}
        subtitle={`Statistik kredensial unit • ${facility?.sub_district ?? ""} • Anda hanya dapat mengakses data Puskesmas Anda`} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Tenaga Kesehatan Unit" value={staff.length} icon={<Users className="h-5 w-5" />} tone="teal" />
        <StatCard label="Total Pengajuan" value={apps.length} icon={<FileText className="h-5 w-5" />} tone="navy" />
        <StatCard label="Menunggu Penetapan" value={pendingApproval.length} tone="gold" icon={<ShieldCheck className="h-5 w-5" />}
          sub="kewenangan klinis" />
        <StatCard label="Kewenangan Aktif Unit" value={authorities.filter((a) => a.status === "aktif").length} tone="emerald" />
      </div>

      {pendingApproval.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-bold text-amber-800">
            {pendingApproval.length} pengajuan menunggu penetapan kewenangan klinis Anda
          </p>
          <p className="mt-1 text-xs text-amber-700">
            Sesuai Permenkes 13/2025 Pasal 178 ayat (5), pimpinan Puskesmas berwenang penuh menetapkan kewenangan
            klinis dengan mempertimbangkan hasil rekomendasi Tim Ad hoc Kredensial.
          </p>
          <Link href="/kepala-puskesmas/penetapan">
            <Button size="sm" variant="gold" className="mt-2.5">Proses Penetapan <ArrowRight className="h-3.5 w-3.5" /></Button>
          </Link>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-bold text-[#0F2E4C]">Status Pengajuan Unit</h3>
            <Link href="/kepala-puskesmas/pengajuan" className="text-xs font-semibold text-teal-700 hover:underline">Lihat semua</Link>
          </div>
          {apps.length === 0 ? (
            <EmptyState title="Belum ada pengajuan unit" />
          ) : (
            <div className="space-y-2">
              {apps.slice(0, 6).map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-[#0F2E4C]">{a.application_number} — {a.profiles?.full_name}</p>
                    <p className="text-slate-500">{APPLICATION_TYPE_LABEL[a.type]} • {a.submitted_at ? fmtDate(a.submitted_at) : "draft"}</p>
                  </div>
                  <Badge tone={APPLICATION_STATUS_TONE[a.status]}>{APPLICATION_STATUS_LABEL[a.status]}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-bold text-[#0F2E4C]"><BookOpen className="h-4 w-4 text-teal-700" /> Logbook Unit Terbaru</h3>
            <Link href="/kepala-puskesmas/logbook" className="text-xs font-semibold text-teal-700 hover:underline">Lihat semua</Link>
          </div>
          <UnitLogbookPreview staffIds={staffIds} />
        </Card>
      </div>

      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-bold text-[#0F2E4C]"><FileSignature className="h-4 w-4 text-teal-700" /> Kewenangan Klinis Aktif Unit</h3>
          <Link href="/kepala-puskesmas/kewenangan" className="text-xs font-semibold text-teal-700 hover:underline">Rincian</Link>
        </div>
        {authorities.filter((a) => a.status === "aktif").length === 0 ? (
          <p className="text-xs text-slate-400">Belum ada kewenangan klinis aktif di unit Anda.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {authorities.filter((a) => a.status === "aktif").slice(0, 6).map((a) => (
              <div key={a.id} className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 text-xs">
                <p className="font-bold text-[#0F2E4C]">{a.clinical_authority_items?.name}</p>
                <p className="text-slate-500">Berlaku s.d. {fmtDate(a.end_date)}</p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function UnitLogbookPreview({ staffIds }: { staffIds: string[] }) {
  const [rows, setRows] = useState<{ id: string; title: string; status: string; user: string; date: string }[]>([]);
  useEffect(() => {
    if (!envConfigured || staffIds.length === 0) return;
    const sb = getSupabase()!;
    sb.from("logbooks").select("*, profiles:profiles!logbooks_user_id_fkey(id, full_name)")
      .in("user_id", staffIds).order("activity_date", { ascending: false }).limit(6)
      .then(({ data }) => {
        const list = (data as unknown as { id: string; activity_title: string; status: string; activity_date: string; profiles?: { full_name: string } }[]) ?? [];
        setRows(list.map((r) => ({ id: r.id, title: r.activity_title, status: r.status, user: r.profiles?.full_name ?? "-", date: r.activity_date })));
      });
  }, [staffIds]);
  if (rows.length === 0) return <p className="text-xs text-slate-400">Belum ada logbook di unit Anda.</p>;
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-2.5 text-xs">
          <div className="min-w-0">
            <p className="truncate font-bold text-[#0F2E4C]">{r.title}</p>
            <p className="text-slate-500">{r.user} • {fmtDate(r.date)}</p>
          </div>
          <Badge tone={LOGBOOK_STATUS_TONE[r.status]}>
            {LOGBOOK_STATUS_LABEL[r.status] ?? r.status}
          </Badge>
        </div>
      ))}
    </div>
  );
}
