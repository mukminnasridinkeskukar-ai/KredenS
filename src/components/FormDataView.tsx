"use client";
/**
 * Tampilan baca-saja seluruh data formulir pengajuan terstruktur
 * (identitas, pendidikan, STR/SIP, kompetensi & pelatihan, pengalaman
 * kerja, foto 4×6 cm). Dipakai panel Asesi, Operator, dan Superadmin.
 */
import { useEffect, useState } from "react";
import { User, GraduationCap, BadgeCheck, Award, BriefcaseBusiness, ImageUp } from "lucide-react";
import { Card, Badge } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import type { ApplicationFormData } from "@/lib/types";

const GENDER_LABEL: Record<string, string> = { L: "Laki-laki", P: "Perempuan" };
const EMP_STATUS_LABEL: Record<string, string> = {
  pns: "PNS", ppk: "PPK", honorer: "Honorer", kontrak: "Kontrak", dosen: "Dosen/Instruktur", lainnya: "Lainnya",
};
const TRAINING_TYPE_LABEL: Record<string, string> = {
  pelatihan: "Pelatihan", workshop: "Workshop", diklat: "Diklat", seminar: "Seminar", kompetensi: "Sertifikasi Kompetensi", lainnya: "Lainnya",
};

export function fmtDmy(d?: string | null): string {
  if (!d) return "-";
  try {
    return new Date(d + (d.length === 10 ? "T00:00:00" : "")).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  } catch { return d; }
}

/** Foto privat dari bucket profile-photos via signed URL (akses sesuai RLS). */
export function SignedPhoto({ path, className }: { path: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !path) return;
    sb.storage.from("profile-photos").createSignedUrl(path, 3600)
      .then(({ data }) => { if (data?.signedUrl) setUrl(data.signedUrl); else setFailed(true); })
      .catch(() => setFailed(true));
  }, [path]);
  if (failed) return <div className={className}>Foto tidak dapat dimuat.</div>;
  if (!url) return <div className={className}>Memuat foto...</div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="Foto 4×6 cm" className={className} />;
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b border-slate-100 py-1.5 last:border-0">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="text-right font-semibold text-slate-700">{value || "-"}</dd>
    </div>
  );
}

function SectionTitle({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <h4 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-[#0F2E4C]">
      <span className="text-teal-700">{icon}</span> {title}
    </h4>
  );
}

export function FormDataView({ data, className }: { data: ApplicationFormData; className?: string }) {
  const idn = data.identitas ?? ({} as ApplicationFormData["identitas"]);
  return (
    <div className={className}>
      {/* Identitas + Foto 4×6 */}
      <Card className="p-5">
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="shrink-0">
            <div className="relative mx-auto w-[120px] overflow-hidden rounded-lg border border-slate-200 bg-slate-50" style={{ aspectRatio: "2/3" }}>
              {data.foto_path ? (
                <SignedPhoto path={data.foto_path} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-300">
                  <ImageUp className="h-6 w-6" />
                  <span className="text-[10px]">Belum ada foto</span>
                </div>
              )}
            </div>
            <p className="mt-1.5 text-center text-[10px] font-semibold text-slate-400">Foto Terbaru 4×6 cm</p>
          </div>
          <div className="min-w-0 flex-1">
            <SectionTitle icon={<User className="h-4 w-4" />} title="Data Identitas" />
            <dl className="text-xs">
              <Row label="Nama Lengkap" value={idn.full_name} />
              <Row label="NIK" value={idn.nik} />
              <Row label="Tempat, Tanggal Lahir" value={[idn.place_of_birth, fmtDmy(idn.date_of_birth)].filter(Boolean).join(", ")} />
              <Row label="Jenis Kelamin" value={GENDER_LABEL[idn.gender] ?? idn.gender} />
              <Row label="Alamat" value={idn.address} />
              <Row label="Nomor HP" value={idn.phone} />
              <Row label="Email" value={idn.email} />
            </dl>
          </div>
        </div>
      </Card>

      {/* Pendidikan */}
      <Card className="p-5">
        <SectionTitle icon={<GraduationCap className="h-4 w-4" />} title="Data Pendidikan" />
        {(data.pendidikan ?? []).length === 0 ? (
          <p className="text-xs text-slate-400">Tidak ada isian pendidikan.</p>
        ) : (
          <div className="space-y-2.5">
            {(data.pendidikan ?? []).map((e, i) => (
              <div key={i} className="rounded-xl border border-slate-200 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#0F2E4C]">{e.degree} — {e.institution}</p>
                  <Badge tone="bg-teal-50 text-teal-700 border-teal-200">{e.start_year || "?"}–{e.end_year || "?"}</Badge>
                </div>
                <dl className="mt-1.5 grid gap-x-4 text-[11px] sm:grid-cols-2">
                  <Row label="Program Studi" value={e.major} />
                  <Row label="No. Ijazah" value={e.diploma_number} />
                  <Row label="Tanggal Ijazah" value={fmtDmy(e.diploma_date)} />
                  <Row label="IPK / Nilai Akhir" value={e.gpa} />
                </dl>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* STR & SIP */}
      <Card className="p-5">
        <SectionTitle icon={<BadgeCheck className="h-4 w-4" />} title="Registrasi & Perizinan (STR / SIP)" />
        <dl className="text-xs">
          <Row label="Nomor STR" value={data.lisensi?.str?.number} />
          <Row label="STR Terbit" value={fmtDmy(data.lisensi?.str?.issue_date)} />
          <Row label="STR Berlaku s.d." value={fmtDmy(data.lisensi?.str?.expiry_date)} />
          <Row label="STR Diterbitkan Oleh" value={data.lisensi?.str?.authority} />
          <Row label="Nomor SIP" value={data.lisensi?.sip?.number} />
          <Row label="SIP Berlaku s.d." value={fmtDmy(data.lisensi?.sip?.expiry_date)} />
          <Row label="SIP Diterbitkan Oleh" value={data.lisensi?.sip?.authority} />
        </dl>
      </Card>

      {/* Kompetensi & Pelatihan */}
      <Card className="p-5">
        <SectionTitle icon={<Award className="h-4 w-4" />} title="Kompetensi & Pelatihan" />
        {(data.pelatihan ?? []).length === 0 ? (
          <p className="text-xs text-slate-400">Tidak ada riwayat pelatihan diisikan.</p>
        ) : (
          <div className="space-y-2">
            {(data.pelatihan ?? []).map((t, i) => (
              <div key={i} className="rounded-lg border border-slate-200 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-[#0F2E4C]">{t.name}</p>
                  <Badge tone="bg-amber-50 text-amber-700 border-amber-200">{TRAINING_TYPE_LABEL[t.training_type] ?? t.training_type ?? "-"}</Badge>
                </div>
                <p className="mt-1 text-slate-500">
                  Penyelenggara: {t.organizer || "-"} • No. Sertifikat: {t.certificate_number || "-"} • Terbit {fmtDmy(t.issue_date)}
                  {t.expiry_date ? ` • berlaku s.d. ${fmtDmy(t.expiry_date)}` : ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Pengalaman Kerja */}
      <Card className="p-5">
        <SectionTitle icon={<BriefcaseBusiness className="h-4 w-4" />} title="Pengalaman Kerja" />
        {(data.pengalaman ?? []).length === 0 ? (
          <p className="text-xs text-slate-400">Tidak ada riwayat pekerjaan diisikan.</p>
        ) : (
          <div className="space-y-2">
            {(data.pengalaman ?? []).map((w, i) => (
              <div key={i} className="rounded-lg border border-slate-200 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-[#0F2E4C]">{w.facility_name || "-"}</p>
                  <Badge tone="bg-sky-50 text-sky-800 border-sky-200">{EMP_STATUS_LABEL[w.employment_status] ?? w.employment_status ?? "-"}</Badge>
                </div>
                <p className="mt-1 text-slate-500">
                  {w.position || "-"}{w.unit ? ` — Unit ${w.unit}` : ""} • {fmtDmy(w.start_date)} s.d. {w.end_date ? fmtDmy(w.end_date) : "sekarang"}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
