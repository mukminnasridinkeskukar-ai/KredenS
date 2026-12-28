"use client";
import { useCallback, useEffect, useState } from "react";
import { FileSignature, Printer } from "lucide-react";
import { PageHeader, Card, Badge, Button, Spinner, EmptyState } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { APP_ORG } from "@/lib/constants";
import { settingNumber } from "@/lib/queries";
import type { AppointmentLetter, ClinicalAuthorityDecision, Facility } from "@/lib/types";
import { fmtDate } from "@/lib/utils";

export default function AsesiSuratPenugasanPage() {
  const { user, profile } = useAuth();
  const [letters, setLetters] = useState<AppointmentLetter[] | null>(null);
  const [decisions, setDecisions] = useState<Record<string, ClinicalAuthorityDecision>>({});
  const [fac, setFac] = useState<Facility | null>(null);
  const [letterDays, setLetterDays] = useState(5);

  const load = useCallback(async () => {
    if (!user || !envConfigured) { setLetters([]); return; }
    const sb = getSupabase()!;
    setLetterDays(await settingNumber(sb, "letter_issued_days", 5));
    const { data } = await sb.from("appointment_letters").select("*, clinical_authority_decisions(*)")
      .eq("user_id", user.id).order("created_at", { ascending: false });
    const rows = (data as AppointmentLetter[]) ?? [];
    setLetters(rows);
    const decIds = rows.map((r) => r.decision_id).filter(Boolean) as string[];
    if (decIds.length) {
      const { data: decs } = await sb.from("clinical_authority_decisions").select("*").in("id", decIds);
      const map: Record<string, ClinicalAuthorityDecision> = {};
      for (const d of (decs as ClinicalAuthorityDecision[]) ?? []) map[d.id] = d;
      setDecisions(map);
    }
    if (profile?.facility_id) {
      const { data: f } = await sb.from("facilities").select("*").eq("id", profile.facility_id).maybeSingle();
      setFac((f as Facility) ?? null);
    }
  }, [user, profile]);

  useEffect(() => { load(); }, [load]);

  if (letters === null) return <Spinner label="Memuat surat penugasan..." />;

  return (
    <div className="space-y-5">
      <PageHeader title="Surat Penugasan" subtitle="Surat penugasan klinis resmi dari pihak berwenang — dapat dilihat, dicetak, dan disimpan sebagai PDF" />

      {letters.length === 0 ? (
        <EmptyState title="Belum ada surat penugasan"
          message={`Surat penugasan klinis diterbitkan setelah kewenangan klinis ditetapkan oleh pimpinan Puskesmas (paling lama ${letterDays} hari kerja setelah kredensial — Permenkes 13/2025 Ps.180 ayat 8).`} />
      ) : (
        letters.map((l) => {
          const dec = l.decision_id ? decisions[l.decision_id] : null;
          const isCancelled = l.status !== "diterbitkan";
          return (
            <div key={l.id}>
              <Card className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-2 font-bold text-[#0F2E4C]">
                      <FileSignature className="h-4 w-4 text-teal-700" /> {l.letter_number}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Terbit: {fmtDate(l.issued_date)} • Berlaku: {l.effective_date ? fmtDate(l.effective_date) : "-"} s.d. {l.expiry_date ? fmtDate(l.expiry_date) : "-"}
                    </p>
                  </div>
                  <Badge tone={isCancelled ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-emerald-50 text-emerald-700 border-emerald-200"}>
                    {l.status === "diterbitkan" ? "Diterbitkan" : l.status === "dicabut" ? "Dicabut" : "Berakhir"}
                  </Badge>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" /> Cetak / Simpan PDF</Button>
                </div>
              </Card>

              {/* Tampilan cetak surat (A4) */}
              <div className="print-page mx-auto mt-3 max-w-3xl rounded-xl border border-slate-200 bg-white p-8 text-[13px] leading-relaxed text-slate-800">
                <div className="text-center">
                  <p className="text-[11px] uppercase tracking-wide">Dinas Kesehatan Kabupaten Kutai Kartanegara</p>
                  <p className="text-xs">{fac?.address ?? APP_ORG}</p>
                </div>
                <hr className="my-4 border-slate-800" />
                <div className="flex justify-between">
                  <div />
                  <div className="text-right">
                    <p className="text-xs">{l.letter_type === "surat_penugasan_klinis" ? "SURAT PENUGASAN KLINIS" : "SURAT PENUGASAN"}</p>
                    <p className="text-xs font-bold">Nomor: {l.letter_number}</p>
                  </div>
                </div>
                <p className="mt-5">Yang bertanda tangan di bawah ini {l.signatory_position ?? "pejabat berwenang"} ({l.signatory_name ?? "-"}), dengan ini menugaskan:</p>
                <table className="mt-3 w-full text-[13px]">
                  <tbody>
                    <tr><td className="w-48 py-1">Nama</td><td>: <b>{profile?.full_name}</b></td></tr>
                    <tr><td className="py-1">Username</td><td>: {profile?.username}</td></tr>
                    <tr><td className="py-1">Fasilitas Kesehatan</td><td>: {fac?.name ?? "-"}</td></tr>
                  </tbody>
                </table>
                <p className="mt-4">untuk melaksanakan kewenangan klinis sesuai rincian kewenangan klinis yang ditetapkan
                melalui {dec ? `keputusan Nomor ${dec.decision_number} tanggal ${fmtDate(dec.decision_date)}` : "penetapan resmi"} dengan
                masa berlaku {l.effective_date ? fmtDate(l.effective_date) : "-"} s.d. {l.expiry_date ? fmtDate(l.expiry_date) : "-"}, di tempat praktik <b>{l.practice_location ?? fac?.name ?? "-"}</b>.</p>
                <p className="mt-3">Rincian kewenangan klinis dilampirkan pada dokumen terpisah dan dapat dilihat pada menu
                “Rincian Kewenangan Klinis”. Pelaksanaan tugas wajib mematuhi standar profesi, standar pelayanan, dan standar
                prosedur operasional (UU No. 17/2023 Pasal 291).</p>
                <div className="mt-8 text-right">
                  <p>{l.signatory_position ?? "Pimpinan Puskesmas"}</p>
                  <p className="mt-12 font-bold underline">{l.signatory_name ?? "........................."}</p>
                </div>
                <p className="mt-8 text-[10px] text-slate-400">
                  Surat ini diterbitkan melalui platform KREDENS Kukar dan keabsahannya dapat diperiksa kepada PIC Dinas Kesehatan.
                  Status: <b>{l.status === "diterbitkan" ? "Diterbitkan" : l.status === "dicabut" ? "Dicabut" : "Berakhir"}</b>.
                </p>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
