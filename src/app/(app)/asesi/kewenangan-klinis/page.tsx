"use client";
import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, History } from "lucide-react";
import { PageHeader, Card, Badge, Spinner, EmptyState } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { settingNumber } from "@/lib/queries";
import type { ClinicalAuthorityDetail, ClinicalAuthorityDecision, ClinicalAuthorityItem } from "@/lib/types";
import { fmtDate, daysUntil } from "@/lib/utils";

interface DetailRow extends ClinicalAuthorityDetail {
  clinical_authority_items?: ClinicalAuthorityItem;
  clinical_authority_decisions?: ClinicalAuthorityDecision;
}

export default function AsesiKewenanganKlinisPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<DetailRow[] | null>(null);
  const [cfg, setCfg] = useState({ reminderMonths: 6, validityYears: 5 });

  const load = useCallback(async () => {
    if (!user || !envConfigured) { setRows([]); return; }
    const sb = getSupabase()!;
    const [reminderMonths, validityYears] = await Promise.all([
      settingNumber(sb, "rekredensial_reminder_months", 6),
      settingNumber(sb, "authority_validity_years", 5),
    ]);
    setCfg({ reminderMonths, validityYears });
    const { data } = await sb.from("clinical_authority_details").select(`
      *,
      clinical_authority_items(*),
      clinical_authority_decisions(*)
    `).eq("user_id", user.id).order("created_at", { ascending: false });
    setRows((data as DetailRow[]) ?? []);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  if (rows === null) return <Spinner label="Memuat kewenangan klinis..." />;

  const active = rows.filter((r) => r.status === "aktif");
  const history = rows.filter((r) => r.status !== "aktif");

  return (
    <div className="space-y-5">
      <PageHeader title="Rincian Kewenangan Klinis"
        subtitle="Daftar kewenangan klinis, rincian tindakan/kompetensi disetujui, status, masa berlaku, tanggal penetapan, dan riwayat perubahan" />

      {rows.length === 0 ? (
        <EmptyState title="Belum ada kewenangan klinis"
          message="Kewenangan klinis ditetapkan oleh pimpinan Puskesmas setelah proses kredensial selesai (Permenkes 13/2025 Ps.178 ayat 5)." />
      ) : (
        <>
          {active.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              {active.map((r) => {
                const dec = r.clinical_authority_decisions;
                const days = daysUntil(r.end_date);
                // Pengingat rekredensial sesuai setting sistem (bawaan 6 bulan)
                const expiring = days !== null && days <= cfg.reminderMonths * 30;
                return (
                  <Card key={r.id} className="p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="flex items-center gap-1.5 font-bold text-[#0F2E4C]">
                          <ShieldCheck className="h-4 w-4 text-teal-700" /> {r.clinical_authority_items?.name ?? "-"}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">Kode: {r.clinical_authority_items?.code}</p>
                      </div>
                      <Badge tone="bg-emerald-50 text-emerald-700 border-emerald-200">AKTIF</Badge>
                    </div>
                    {r.scope_description && <p className="mt-2 text-xs text-slate-600">{r.scope_description}</p>}
                    <dl className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs">
                      <div className="flex justify-between"><dt className="text-slate-500">Penetapan</dt><dd>{dec ? `${dec.decision_number} • ${fmtDate(dec.decision_date)}` : "-"}</dd></div>
                      <div className="flex justify-between"><dt className="text-slate-500">Berlaku</dt><dd>{fmtDate(r.start_date)} s.d. {fmtDate(r.end_date)}</dd></div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Sisa waktu</dt>
                        <dd className={expiring ? "font-bold text-orange-600" : ""}>
                          {days !== null ? `${days} hari` : "-"} {expiring && "— segera ajukan rekredensial"}
                        </dd>
                      </div>
                    </dl>
                    {r.clinical_authority_items?.description && (
                      <p className="mt-2 rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-500">{r.clinical_authority_items.description}</p>
                    )}
                  </Card>
                );
              })}
            </div>
          )}

          {history.length > 0 && (
            <Card className="p-5">
              <h3 className="mb-3 flex items-center gap-2 font-bold text-[#0F2E4C]"><History className="h-4 w-4 text-slate-400" /> Riwayat Perubahan / Berakhir</h3>
              <div className="space-y-2">
                {history.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs">
                    <div>
                      <p className="font-bold text-slate-700">{r.clinical_authority_items?.name ?? "-"}</p>
                      <p className="text-slate-500">{r.clinical_authority_decisions?.decision_number} • {fmtDate(r.start_date)} s.d. {fmtDate(r.end_date)}</p>
                    </div>
                    <Badge tone={r.status === "dicabut" ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-slate-100 text-slate-600 border-slate-200"}>
                      {r.status.toUpperCase()}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs leading-relaxed text-blue-800">
            <b>Catatan rekredensial (Permenkes 13/2025 Ps.180):</b> kewenangan klinis berlaku {cfg.validityYears} tahun.
            Rekredensial dapat dilakukan lebih awal bila terdapat perubahan kualifikasi/kompetensi, pasca pembinaan
            pelanggaran etik/disiplin, hasil monev praktik, gangguan kesehatan, atau perpindahan fasilitas kesehatan.
            Pengingat muncul sekitar {cfg.reminderMonths} bulan sebelum masa berakhir.
          </div>
        </>
      )}
    </div>
  );
}
