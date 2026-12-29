"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Filter } from "lucide-react";
import { Card, StatCard, Button, Select, Spinner, PageHeader, Badge } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE, APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { APP_SELECT_LIGHT } from "@/lib/queries";
import type { CredentialingApplication, Facility, Profession } from "@/lib/types";
import { downloadCsv, fmtDate } from "@/lib/utils";

export function ReportsView({ title, subtitle, facilityScope }: {
  title: string;
  subtitle: string;
  facilityScope?: string | null; // batasi ke fasilitas tertentu (kepala puskesmas)
}) {
  const { user } = useAuth();
  const [apps, setApps] = useState<CredentialingApplication[] | null>(null);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [professions, setProfessions] = useState<Profession[]>([]);
  const [fFac, setFFac] = useState(facilityScope ?? "");
  const [fProf, setFProf] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [fType, setTypeF] = useState("");

  const load = useCallback(async () => {
    if (!user || !envConfigured) { setApps([]); return; }
    const sb = getSupabase()!;
    const list = await sb.from("credentialing_applications").select(APP_SELECT_LIGHT).order("created_at", { ascending: false }).limit(1000);
    setApps((list.data as unknown as CredentialingApplication[]) ?? []);
    const [f, p] = await Promise.all([
      sb.from("facilities").select("id, name").order("name"),
      sb.from("professions").select("id, name").order("name"),
    ]);
    setFacilities((f.data as Facility[]) ?? []);
    setProfessions((p.data as Profession[]) ?? []);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => (apps ?? []).filter((a) => {
    if (facilityScope && a.facility_id !== facilityScope) return false;
    if (!facilityScope && fFac && a.facility_id !== fFac) return false;
    if (fProf && a.profession_id !== fProf) return false;
    if (fStatus && a.status !== fStatus) return false;
    if (fType && a.type !== fType) return false;
    return true;
  }), [apps, fFac, fProf, fStatus, fType, facilityScope]);

  const stats = useMemo(() => {
    const a = filtered;
    return {
      total: a.length,
      verifikasi: a.filter((x) => ["diajukan", "menunggu_verifikasi", "dalam_pemeriksaan"].includes(x.status)).length,
      perbaikan: a.filter((x) => x.status === "perlu_perbaikan").length,
      penilaian: a.filter((x) => ["menunggu_penilaian", "dalam_penilaian", "menunggu_rekomendasi"].includes(x.status)).length,
      persetujuan: a.filter((x) => x.status === "menunggu_persetujuan").length,
      selesai: a.filter((x) => ["disetujui", "selesai", "rekredensial"].includes(x.status)).length,
      ditolak: a.filter((x) => x.status === "ditolak").length,
    };
  }, [filtered]);

  const perFacility = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of filtered) {
      const key = a.facilities?.name ?? "Tidak diketahui";
      map[key] = (map[key] ?? 0) + 1;
    }
    return Object.entries(map).sort((x, y) => y[1] - x[1]);
  }, [filtered]);

  const perProfession = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of filtered) {
      const key = a.professions?.name ?? "Tidak diketahui";
      map[key] = (map[key] ?? 0) + 1;
    }
    return Object.entries(map).sort((x, y) => y[1] - x[1]);
  }, [filtered]);

  function exportCsv() {
    downloadCsv(
      `laporan-kredensial-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Nomor", "Asesi", "Jenis", "Profesi", "Fasilitas", "Status", "Diajukan", "Disetujui", "Selesai"],
      filtered.map((a) => [
        a.application_number,
        a.profiles?.full_name ?? "",
        APPLICATION_TYPE_LABEL[a.type],
        a.professions?.name ?? "",
        a.facilities?.name ?? "",
        APPLICATION_STATUS_LABEL[a.status],
        a.submitted_at ? fmtDate(a.submitted_at) : "",
        a.decided_at ? fmtDate(a.decided_at) : "",
        a.completed_at ? fmtDate(a.completed_at) : "",
      ])
    );
  }

  if (apps === null) return <Spinner label="Menyusun laporan..." />;

  return (
    <div>
      <PageHeader title={title} subtitle={subtitle}
        actions={
          <Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4" /> Export CSV</Button>
        } />

      <Card className="mb-5 p-4">
        <p className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
          <Filter className="h-3.5 w-3.5" /> Filter
        </p>
        <div className="grid gap-3 sm:grid-cols-4">
          {!facilityScope && (
            <Select value={fFac} onChange={(e) => setFFac(e.target.value)}>
              <option value="">Semua Fasilitas</option>
              {facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </Select>
          )}
          <Select value={fProf} onChange={(e) => setFProf(e.target.value)}>
            <option value="">Semua Profesi</option>
            {professions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          <Select value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
            <option value="">Semua Status</option>
            {Object.entries(APPLICATION_STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          <Select value={fType} onChange={(e) => setTypeF(e.target.value)}>
            <option value="">Semua Jenis</option>
            {Object.entries(APPLICATION_TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-7">
        <StatCard label="Total" value={stats.total} />
        <StatCard label="Verifikasi" value={stats.verifikasi} tone="gold" />
        <StatCard label="Perbaikan" value={stats.perbaikan} tone="rose" />
        <StatCard label="Penilaian" value={stats.penilaian} tone="violet" />
        <StatCard label="Persetujuan" value={stats.persetujuan} tone="navy" />
        <StatCard label="Selesai" value={stats.selesai} tone="emerald" />
        <StatCard label="Ditolak" value={stats.ditolak} tone="rose" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-3 font-bold text-[#0F2E4C]">Distribusi per Fasilitas</h3>
          {perFacility.length === 0 ? <p className="text-xs text-slate-400">Tidak ada data.</p> : (
            <div className="space-y-2">
              {perFacility.map(([name, n]) => (
                <div key={name}>
                  <div className="flex justify-between text-xs">
                    <span className="truncate text-slate-600">{name}</span>
                    <span className="font-bold text-teal-700">{n}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-teal-600" style={{ width: `${(n / stats.total) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card className="p-5">
          <h3 className="mb-3 font-bold text-[#0F2E4C]">Distribusi per Profesi</h3>
          {perProfession.length === 0 ? <p className="text-xs text-slate-400">Tidak ada data.</p> : (
            <div className="space-y-2">
              {perProfession.map(([name, n]) => (
                <div key={name}>
                  <div className="flex justify-between text-xs">
                    <span className="truncate text-slate-600">{name}</span>
                    <span className="font-bold text-teal-700">{n}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-[#C9A227]" style={{ width: `${(n / stats.total) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-5 p-5">
        <h3 className="mb-3 font-bold text-[#0F2E4C]">Detail Pengajuan ({filtered.length})</h3>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead>
              <tr className="bg-slate-50">
                {["Nomor", "Asesi", "Profesi", "Fasilitas", "Status", "Diajukan"].map((h) => (
                  <th key={h} className="px-3 py-2 text-left text-xs font-bold uppercase text-slate-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.slice(0, 50).map((a) => (
                <tr key={a.id}>
                  <td className="px-3 py-2 text-xs font-semibold">{a.application_number}</td>
                  <td className="px-3 py-2 text-xs">{a.profiles?.full_name ?? "-"}</td>
                  <td className="px-3 py-2 text-xs">{a.professions?.name ?? "-"}</td>
                  <td className="px-3 py-2 text-xs">{a.facilities?.name ?? "-"}</td>
                  <td className="px-3 py-2"><Badge tone={APPLICATION_STATUS_TONE[a.status]}>{APPLICATION_STATUS_LABEL[a.status]}</Badge></td>
                  <td className="px-3 py-2 text-xs">{a.submitted_at ? fmtDate(a.submitted_at) : "-"}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="py-8 text-center text-sm text-slate-400">Tidak ada data sesuai filter.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {filtered.length > 50 && <p className="mt-2 text-xs text-slate-400">Menampilkan 50 dari {filtered.length} — gunakan Export CSV untuk data lengkap.</p>}
      </Card>
    </div>
  );
}
