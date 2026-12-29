"use client";
/**
 * PENGAJUAN KREDENSIAL — WIZARD DATA TERSTRUKTUR.
 * Prinsip: pengajuan berbasis PENGISIAN DATA, bukan pengumpulan file dokumen.
 * Satu-satunya file yang diunggah: FOTO TERBARU FORMAL 4×6 CM.
 *
 * Tahapan: Jenis → Identitas → Pendidikan → STR & SIP → Kompetensi &
 * Pelatihan → Pengalaman Kerja → Foto 4×6 → Ringkasan & Pernyataan → Kirim.
 * Data tersimpan permanen di Supabase (profiles, education_records,
 * professional_licenses, training_records, employment_records) dan
 * snapshot per pengajuan pada credentialing_applications.form_data.
 * Draft dapat disimpan dan dilanjutkan (?id=).
 */
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Send, Save, FilePlus2, ArrowLeft, ArrowRight, User, GraduationCap, BadgeCheck,
  Award, BriefcaseBusiness, ImageUp, ClipboardCheck, Plus, Trash2, CheckCircle2,
} from "lucide-react";
import { PageHeader, Card, Field, Input, Select, Textarea, Button, useToast, Spinner, EmptyState } from "@/components/ui";
import Link from "next/link";
import { PhotoUpload4x6 } from "@/components/PhotoUpload4x6";
import { useAuth } from "@/lib/auth";
import { getSupabase, dbErrorMessage, envConfigured } from "@/lib/supabase";
import { APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { fetchProfessions } from "@/lib/queries";
import type { ApplicationFormData, CredentialingPeriod, EducationRecord, EmploymentRecord, ProfessionalLicense, Profession, TrainingRecord } from "@/lib/types";
import { cn } from "@/lib/utils";

/* ------------------------------ Tipe baris form --------------------------- */
interface EduRow { id?: string; degree: string; institution: string; major: string; start_year: string; end_year: string; diploma_number: string; diploma_date: string; gpa: string }
interface TrainRow { id?: string; name: string; training_type: string; organizer: string; certificate_number: string; issue_date: string; expiry_date: string }
interface WorkRow { id?: string; facility_name: string; position: string; unit: string; start_date: string; end_date: string; employment_status: string }
interface LicenseRow { number: string; issue_date: string; expiry_date: string; authority: string }

const emptyEdu = (): EduRow => ({ degree: "S1", institution: "", major: "", start_year: "", end_year: "", diploma_number: "", diploma_date: "", gpa: "" });
const emptyTrain = (): TrainRow => ({ name: "", training_type: "pelatihan", organizer: "", certificate_number: "", issue_date: "", expiry_date: "" });
const emptyWork = (): WorkRow => ({ facility_name: "", position: "", unit: "", start_date: "", end_date: "", employment_status: "pns" });

const DEGREE_OPTIONS = [
  { value: "SMA/SMK", label: "SMA/SMK" }, { value: "D3", label: "D3" }, { value: "D4", label: "D4" },
  { value: "S1", label: "S1" }, { value: "Profesi", label: "Profesi" }, { value: "S2", label: "S2" },
  { value: "S3", label: "S3" }, { value: "Lainnya", label: "Lainnya" },
];
const TRAIN_TYPE_OPTIONS = [
  { value: "pelatihan", label: "Pelatihan" }, { value: "workshop", label: "Workshop" },
  { value: "diklat", label: "Diklat" }, { value: "seminar", label: "Seminar" },
  { value: "kompetensi", label: "Sertifikasi Kompetensi" }, { value: "lainnya", label: "Lainnya" },
];
const EMP_STATUS_OPTIONS = [
  { value: "pns", label: "PNS" }, { value: "ppk", label: "PPK" }, { value: "honorer", label: "Honorer" },
  { value: "kontrak", label: "Kontrak" }, { value: "dosen", label: "Dosen/Instruktur" }, { value: "lainnya", label: "Lainnya" },
];

const STEPS = [
  { key: "jenis", label: "Jenis Pengajuan", icon: FilePlus2 },
  { key: "identitas", label: "Data Identitas", icon: User },
  { key: "pendidikan", label: "Data Pendidikan", icon: GraduationCap },
  { key: "lisensi", label: "STR & SIP", icon: BadgeCheck },
  { key: "pelatihan", label: "Kompetensi & Pelatihan", icon: Award },
  { key: "pengalaman", label: "Pengalaman Kerja", icon: BriefcaseBusiness },
  { key: "foto", label: "Foto 4×6 cm", icon: ImageUp },
  { key: "ringkasan", label: "Ringkasan & Kirim", icon: ClipboardCheck },
];

interface AppForm {
  type: string; profession_id: string; period_id: string; motivation: string;
  identitas: ApplicationFormData["identitas"];
  pendidikan: EduRow[];
  str: LicenseRow; sip: LicenseRow;
  pelatihan: TrainRow[];
  pengalaman: WorkRow[];
  foto_path: string | null;
  pernyataan: boolean;
}

function Wizard() {
  const params = useSearchParams();
  const editId = params.get("id") ?? "";
  const router = useRouter();
  const { user, profile, role } = useAuth();
  const { push } = useToast();
  const [step, setStep] = useState(0);
  const [professions, setProfessions] = useState<Profession[]>([]);
  const [periods, setPeriods] = useState<CredentialingPeriod[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<"draft" | "kirim" | null>(null);
  const [appId, setAppId] = useState<string>(editId);
  const [appNumber, setAppNumber] = useState<string>("");
  const [editStatus, setEditStatus] = useState<string>("");
  /** Hanya draft & perlu_perbaikan yang boleh diedit lewat wizard (guard DB). */
  const [blocked, setBlocked] = useState(false);

  const [form, setForm] = useState<AppForm>({
    type: "kredensial_awal", profession_id: "", period_id: "", motivation: "",
    identitas: { full_name: "", nik: "", place_of_birth: "", date_of_birth: "", gender: "", address: "", phone: "", email: "" },
    pendidikan: [emptyEdu()],
    str: { number: "", issue_date: "", expiry_date: "", authority: "" },
    sip: { number: "", issue_date: "", expiry_date: "", authority: "" },
    pelatihan: [],
    pengalaman: [],
    foto_path: null,
    pernyataan: false,
  });

  /* ------------------------------- Muat data ------------------------------ */
  const load = useCallback(async () => {
    if (!user || !envConfigured) { setLoading(false); return; }
    const sb = getSupabase()!;
    fetchProfessions(sb).then(setProfessions);
    sb.from("credentialing_periods").select("*").in("status", ["aktif"]).order("start_date")
      .then(({ data }) => { if (data) setPeriods(data as CredentialingPeriod[]); });

    const [edu, lic, train, work] = await Promise.all([
      sb.from("education_records").select("*").eq("user_id", user.id).order("created_at"),
      sb.from("professional_licenses").select("*").eq("user_id", user.id),
      sb.from("training_records").select("*").eq("user_id", user.id).order("created_at"),
      sb.from("employment_records").select("*").eq("user_id", user.id).order("start_date"),
    ]);

    // Profil (identitas canonical)
    const { data: prof } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
    const p = prof as Record<string, string> | null;

    let base: AppForm = {
      type: "kredensial_awal",
      profession_id: p?.profession_id ?? "",
      period_id: "",
      motivation: "",
      identitas: {
        full_name: p?.full_name ?? "", nik: p?.nik ?? "", place_of_birth: p?.place_of_birth ?? "",
        date_of_birth: p?.date_of_birth ?? "", gender: p?.gender ?? "", address: p?.address ?? "",
        phone: p?.phone ?? "", email: p?.email ?? "",
      },
      pendidikan: ((edu.data as EducationRecord[]) ?? []).map((e) => ({
        id: e.id, degree: e.degree, institution: e.institution, major: e.major ?? "",
        start_year: e.start_year ? String(e.start_year) : "", end_year: e.end_year ? String(e.end_year) : "",
        diploma_number: e.diploma_number ?? "", diploma_date: e.diploma_date ?? "", gpa: e.gpa != null ? String(e.gpa) : "",
      })),
      str: { number: "", issue_date: "", expiry_date: "", authority: "" },
      sip: { number: "", issue_date: "", expiry_date: "", authority: "" },
      pelatihan: ((train.data as TrainingRecord[]) ?? []).map((t) => ({
        id: t.id, name: t.name, training_type: t.training_type ?? "pelatihan", organizer: t.organizer ?? "",
        certificate_number: t.certificate_number ?? "", issue_date: t.issue_date ?? "", expiry_date: t.expiry_date ?? "",
      })),
      pengalaman: ((work.data as EmploymentRecord[]) ?? []).map((w) => ({
        id: w.id, facility_name: w.facility_name ?? "", position: w.position ?? "", unit: w.unit ?? "",
        start_date: w.start_date ?? "", end_date: w.end_date ?? "", employment_status: w.employment_status ?? "pns",
      })),
      foto_path: p?.photo_url ?? null,
      pernyataan: false,
    };
    for (const l of (lic.data as ProfessionalLicense[]) ?? []) {
      if (l.license_type === "str") base.str = { number: l.license_number, issue_date: l.issue_date ?? "", expiry_date: l.expiry_date ?? "", authority: l.issuing_authority ?? "" };
      if (l.license_type === "sip") base.sip = { number: l.license_number, issue_date: l.issue_date ?? "", expiry_date: l.expiry_date ?? "", authority: l.issuing_authority ?? "" };
    }
    if (base.pendidikan.length === 0) base.pendidikan = [emptyEdu()];

    // Edit draft / perlu_perbaikan: prioritas snapshot form_data per pengajuan
    if (editId) {
      const { data: app } = await sb.from("credentialing_applications").select("id, application_number, status, type, profession_id, period_id, motivation, form_data").eq("id", editId).maybeSingle();
      const a = app as { id: string; application_number: string; status: string; type: string; profession_id: string; period_id: string | null; motivation: string | null; form_data: ApplicationFormData | null } | null;
      if (a) {
        setAppId(a.id); setAppNumber(a.application_number); setEditStatus(a.status);
        if (a.status !== "draft" && a.status !== "perlu_perbaikan") {
          setBlocked(true);
          setLoading(false);
          return;
        }
        const snap = a.form_data;
        base = {
          type: a.type, profession_id: a.profession_id ?? base.profession_id, period_id: a.period_id ?? "",
          motivation: a.motivation ?? "",
          identitas: snap?.identitas ?? base.identitas,
          pendidikan: snap?.pendidikan?.length ? snap.pendidikan : base.pendidikan,
          str: snap?.lisensi?.str?.number ? snap.lisensi.str : base.str,
          sip: snap?.lisensi?.sip?.number ? snap.lisensi.sip : base.sip,
          pelatihan: snap?.pelatihan ?? base.pelatihan,
          pengalaman: snap?.pengalaman ?? base.pengalaman,
          foto_path: snap?.foto_path ?? base.foto_path,
          pernyataan: snap?.pernyataan ?? false,
        };
        if (base.pendidikan.length === 0) base.pendidikan = [emptyEdu()];
      }
    }
    setForm(base);
    setLoading(false);
  }, [user, editId]);

  useEffect(() => { load(); }, [load]);

  /* ------------------------------ Utilitas form --------------------------- */
  function updIdentitas(k: keyof ApplicationFormData["identitas"], v: string) {
    setForm((f) => ({ ...f, identitas: { ...f.identitas, [k]: v } }));
  }
  function mapRow<T>(list: T[], idx: number, patch: Partial<T>): T[] {
    return list.map((r, i) => (i === idx ? { ...r, ...patch } : r));
  }

  /* ------------------------------ Validasi -------------------------------- */
  function validateStep(s: number): string {
    if (s === 0) {
      if (!form.type) return "Pilih jenis pengajuan.";
      if (!form.profession_id) return "Pilih profesi yang diajukan.";
      return "";
    }
    if (s === 1) {
      const idn = form.identitas;
      if (!idn.full_name.trim()) return "Nama lengkap wajib diisi.";
      if (!/^\d{16}$/.test(idn.nik.trim())) return "NIK harus 16 digit angka.";
      if (!idn.place_of_birth.trim() || !idn.date_of_birth) return "Tempat & tanggal lahir wajib diisi.";
      if (!idn.gender) return "Pilih jenis kelamin.";
      if (!idn.address.trim()) return "Alamat wajib diisi.";
      if (!/^[0-9+\-\s]{8,17}$/.test(idn.phone.trim())) return "Nomor HP tidak valid (8–17 digit).";
      if (idn.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(idn.email.trim())) return "Format email tidak valid.";
      return "";
    }
    if (s === 2) {
      if (form.pendidikan.length === 0) return "Tambahkan minimal satu riwayat pendidikan.";
      for (let i = 0; i < form.pendidikan.length; i++) {
        const e = form.pendidikan[i];
        if (!e.degree || !e.institution.trim()) return `Pendidikan #${i + 1}: jenjang & institusi wajib diisi.`;
        if (e.start_year && !/^\d{4}$/.test(e.start_year)) return `Pendidikan #${i + 1}: tahun masuk 4 digit.`;
        if (!/^\d{4}$/.test(e.end_year)) return `Pendidikan #${i + 1}: tahun lulus wajib (4 digit).`;
      }
      return "";
    }
    if (s === 3) {
      if (!form.str.number.trim()) return "Nomor STR wajib diisi.";
      if (!form.str.issue_date) return "Tanggal penerbitan STR wajib diisi.";
      return "";
    }
    if (s === 4) {
      for (let i = 0; i < form.pelatihan.length; i++) {
        if (!form.pelatihan[i].name.trim()) return `Pelatihan #${i + 1}: nama kompetensi/pelatihan wajib diisi.`;
      }
      return "";
    }
    if (s === 5) {
      for (let i = 0; i < form.pengalaman.length; i++) {
        const w = form.pengalaman[i];
        if (!w.facility_name.trim() || !w.position.trim()) return `Pengalaman #${i + 1}: nama fasilitas & jabatan wajib diisi.`;
        if (w.start_date && w.end_date && w.end_date < w.start_date) return `Pengalaman #${i + 1}: tanggal selesai sebelum tanggal mulai.`;
      }
      return "";
    }
    if (s === 6) {
      if (!form.foto_path) return "Unggah foto terbaru 4×6 cm sebelum melanjutkan.";
      return "";
    }
    return "";
  }

  const stepError = useMemo(() => validateStep(step), [form, step]);

  /* --------------------------- Sinkronisasi data -------------------------- */
  async function syncRecords(sb: NonNullable<ReturnType<typeof getSupabase>>, uid: string, linkedAppId: string): Promise<string | null> {
    // 1. Profil — identitas canonical
    const profUpd: Record<string, unknown> = { ...form.identitas };
    if (form.foto_path) profUpd.photo_url = form.foto_path;
    const { error: e1 } = await sb.from("profiles").update(profUpd).eq("id", uid);
    if (e1) return dbErrorMessage(e1);

    // 2. Pendidikan — diff-sync (ubah/ tambah/ hapus sesuai isian wizard)
    const eduKeep = new Set(form.pendidikan.filter((r) => r.id).map((r) => r.id!));
    const { data: eduOld } = await sb.from("education_records").select("id").eq("user_id", uid);
    const eduDel = ((eduOld as { id: string }[]) ?? []).filter((e) => !eduKeep.has(e.id));
    if (eduDel.length) await sb.from("education_records").delete().in("id", eduDel.map((e) => e.id));
    for (const r of form.pendidikan) {
      const payload = {
        degree: r.degree, institution: r.institution, major: r.major || null,
        start_year: r.start_year ? parseInt(r.start_year, 10) : null,
        end_year: r.end_year ? parseInt(r.end_year, 10) : null,
        diploma_number: r.diploma_number || null,
        diploma_date: r.diploma_date || null,
        gpa: r.gpa ? parseFloat(r.gpa) : null,
      };
      const { error } = r.id
        ? await sb.from("education_records").update(payload).eq("id", r.id)
        : await sb.from("education_records").insert({ ...payload, user_id: uid });
      if (error) return dbErrorMessage(error);
    }

    // 3. STR & SIP — upsert (unik per pemohon + jenis + nomor)
    for (const [type, row] of [["str", form.str], ["sip", form.sip]] as const) {
      if (!row.number.trim()) continue;
      const { error } = await sb.from("professional_licenses").upsert({
        user_id: uid, license_type: type, license_number: row.number.trim(),
        profession_id: form.profession_id || null,
        issue_date: row.issue_date || null, expiry_date: row.expiry_date || null,
        issuing_authority: row.authority || null,
      }, { onConflict: "user_id,license_type,license_number" });
      if (error) return dbErrorMessage(error);
    }

    // 4. Kompetensi & pelatihan — diff-sync (terhubung ke pengajuan)
    const trainKeep = new Set(form.pelatihan.filter((r) => r.id).map((r) => r.id!));
    const { data: trainOld } = await sb.from("training_records").select("id").eq("user_id", uid);
    const trainDel = ((trainOld as { id: string }[]) ?? []).filter((t) => !trainKeep.has(t.id));
    if (trainDel.length) await sb.from("training_records").delete().in("id", trainDel.map((t) => t.id));
    for (const r of form.pelatihan) {
      const payload = {
        application_id: linkedAppId, name: r.name, training_type: r.training_type || null,
        organizer: r.organizer || null, certificate_number: r.certificate_number || null,
        issue_date: r.issue_date || null, expiry_date: r.expiry_date || null,
      };
      const { error } = r.id
        ? await sb.from("training_records").update(payload).eq("id", r.id)
        : await sb.from("training_records").insert({ ...payload, user_id: uid });
      if (error) return dbErrorMessage(error);
    }

    // 5. Pengalaman kerja — diff-sync
    const workKeep = new Set(form.pengalaman.filter((r) => r.id).map((r) => r.id!));
    const { data: workOld } = await sb.from("employment_records").select("id").eq("user_id", uid);
    const workDel = ((workOld as { id: string }[]) ?? []).filter((w) => !workKeep.has(w.id));
    if (workDel.length) await sb.from("employment_records").delete().in("id", workDel.map((w) => w.id));
    for (const r of form.pengalaman) {
      const payload = {
        position: r.position || null, unit: r.unit || null, facility_name: r.facility_name || null,
        start_date: r.start_date || null, end_date: r.end_date || null,
        employment_status: r.employment_status || null,
      };
      const { error } = r.id
        ? await sb.from("employment_records").update(payload).eq("id", r.id)
        : await sb.from("employment_records").insert({ ...payload, user_id: uid });
      if (error) return dbErrorMessage(error);
    }
    return null;
  }

  function snapshot(): ApplicationFormData {
    return {
      identitas: form.identitas,
      pendidikan: form.pendidikan.map(({ id, ...r }) => r),
      lisensi: { str: form.str, sip: form.sip },
      pelatihan: form.pelatihan.map(({ id, ...r }) => r),
      pengalaman: form.pengalaman.map(({ id, ...r }) => r),
      foto_path: form.foto_path,
      pernyataan: form.pernyataan,
    };
  }

  /* --------------------------------- Simpan ------------------------------- */
  async function save(kirim: boolean) {
    // Validasi seluruh langkah bila mengirim
    if (kirim) {
      for (let s = 0; s < STEPS.length; s++) {
        const err = validateStep(s);
        if (err) { push(`Langkah "${STEPS[s].label}": ${err}`, "error"); setStep(s); return; }
      }
      if (!form.foto_path) { push("Unggah foto terbaru 4×6 cm terlebih dahulu.", "error"); setStep(6); return; }
      if (!form.pernyataan) { push("Centang pernyataan kebenaran data sebelum mengirim.", "error"); return; }
      if (!profile?.facility_id) {
        push("Lengkapi Fasilitas Kesehatan pada menu Profil terlebih dahulu — pengajuan tanpa fasilitas tidak dapat diproses.", "error");
        return;
      }
    } else {
      // Draft: wajib melewati langkah jenis (data dasar) saja
      const err0 = validateStep(0);
      if (err0) { push(err0, "error"); setStep(0); return; }
    }
    setSaving(kirim ? "kirim" : "draft");
    try {
      const sb = getSupabase()!;
      // 1. Pastikan baris pengajuan (INSERT selalu draft — divalidasi trigger)
      let id = appId;
      let number = appNumber;
      if (!id) {
        const { data, error } = await sb.from("credentialing_applications").insert({
          applicant_id: user!.id, type: form.type, profession_id: form.profession_id,
          period_id: form.period_id || null, facility_id: profile?.facility_id || null,
          motivation: form.motivation || null, status: "draft", current_stage: "Draft",
        }).select("id, application_number").single();
        if (error) { push(dbErrorMessage(error), "error"); return; }
        id = data.id; number = data.application_number;
        setAppId(id); setAppNumber(number);
      }

      // 2. Sinkronkan data terstruktur + foto (tabel terpisah — bukan kolom pengajuan)
      const syncErr = await syncRecords(sb, user!.id, id);
      if (syncErr) { push(syncErr, "error"); return; }

      // 3. Snapshot formulir ke pengajuan.
      //    PENTING: perubahan kolom pengajuan dilakukan dalam SATU update agar
      //    sesuai guard status di database —
      //    • draft  → draft : simpan draft
      //    • draft / perlu_perbaikan → diajukan : kirim / kirim ulang
      const upd: Record<string, unknown> = {
        type: form.type, profession_id: form.profession_id,
        period_id: form.period_id || null, motivation: form.motivation || null,
        form_data: snapshot(),
      };
      if (kirim) {
        upd.status = "diajukan";
        upd.submitted_at = new Date().toISOString();
        upd.current_stage = "Menunggu pemeriksaan Operator";
      }
      const { error } = await sb.from("credentialing_applications").update(upd).eq("id", id);
      if (error) { push(dbErrorMessage(error), "error"); return; }

      if (kirim) {
        push(editStatus === "perlu_perbaikan"
          ? `Data diperbarui & pengajuan ${number} dikirim ulang.`
          : `Pengajuan ${number} berhasil dikirim. Nomor registrasi Anda: ${number}.`);
        router.push(`/asesi/pengajuan/detail?id=${id}`);
      } else {
        push(`Draft ${number} tersimpan. Anda dapat melanjutkan kapan saja.`);
      }
    } finally {
      setSaving(null);
    }
  }

  /* --------------------------------- Render ------------------------------- */
  if (loading) return <Spinner label="Menyiapkan formulir pengajuan..." />;
  if (!user || !profile) return <Spinner label="Memuat profil..." />;
  if (blocked) {
    return <EmptyState title="Pengajuan tidak dapat diubah" message="Hanya pengajuan berstatus Draft atau Perlu Perbaikan yang dapat diperbarui melalui wizard. Pengajuan yang sedang diproses tidak boleh diubah sementara."
      action={<Link href="/asesi/pengajuan"><Button size="sm">Kembali ke Daftar Pengajuan</Button></Link>} />;
  }
  if (role && role !== "asesi") {
    // Mode tinjau Superadmin: formulir pengajuan HANYA milik Asesi. Pengajuan
    // dibuat atas nama pemohon yang login — Superadmin tetap bisa MELIHAT semua
    // pengajuan dari panelnya sendiri (server menolak pengajuan atas nama lain).
    return <EmptyState title="Menu Khusus Asesi" message="Formulir pengajuan kredensial diisi oleh pemohon (Asesi) atas akunnya sendiri. Untuk memeriksa atau mengelola pengajuan, gunakan menu Pengajuan Kredensial pada panel Superadmin."
      action={<Link href="/superadmin/pengajuan"><Button size="sm">Ke Panel Superadmin</Button></Link>} />;
  }

  const isPerbaikan = editStatus === "perlu_perbaikan";
  const isDraftEdit = editStatus === "draft";
  const prog = Math.round(((step + 1) / STEPS.length) * 100);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title={isPerbaikan ? "Perbaiki Data Pengajuan" : isDraftEdit ? "Lanjutkan Pengajuan" : "Pengajuan Kredensial Baru"}
        subtitle={
          isPerbaikan
            ? "Perbaiki isian data sesuai catatan Operator, lalu kirim ulang. Tidak ada dokumen yang perlu diunggah — cukup data dan foto 4×6 cm."
            : "Formulir data terstruktur — tanpa unggah dokumen persyaratan. Satu-satunya file yang diunggah: foto terbaru 4×6 cm."
        }
      />

      {/* Indikator progres */}
      <Card className="mb-5 p-4">
        <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const done = i < step;
            const active = i === step;
            return (
              <button key={s.key} type="button" onClick={() => i <= step && setStep(i)}
                className={cn("flex min-w-0 flex-1 flex-col items-center gap-1", i > step && "cursor-default opacity-50")}>
                <div className="flex w-full items-center">
                  <div className={cn("h-0.5 flex-1", i === 0 ? "opacity-0" : i <= step ? "bg-teal-600" : "bg-slate-200")} />
                  <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2",
                    active ? "border-teal-600 bg-teal-600 text-white" : done ? "border-teal-600 bg-teal-50 text-teal-700" : "border-slate-200 bg-white text-slate-400")}>
                    {done ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                  </span>
                  <div className={cn("h-0.5 flex-1", i === STEPS.length - 1 ? "opacity-0" : i < step ? "bg-teal-600" : "bg-slate-200")} />
                </div>
                <span className={cn("whitespace-nowrap text-[10px] leading-tight", active ? "font-bold text-teal-700" : "text-slate-400")}>{s.label}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-teal-600 transition-all" style={{ width: `${prog}%` }} />
        </div>
        <p className="mt-1 text-right text-[10px] text-slate-400">Langkah {step + 1} dari {STEPS.length} • {prog}%</p>
      </Card>

      {isPerbaikan && step === 0 && (
        <div className="mb-5 rounded-xl border border-orange-200 bg-orange-50 p-4 text-xs text-orange-800">
          <b>Catatan perbaikan Operator:</b> periksa pada halaman detail pengajuan; perbaiki isian pada langkah terkait, lalu
          gunakan tombol <b>Perbarui Data & Kirim Ulang</b> pada langkah terakhir.
        </div>
      )}

      {/* ============ LANGKAH 0: JENIS PENGAJUAN ============ */}
      {step === 0 && (
        <Card className="p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Jenis Pengajuan" required hint="Rekredensial dilakukan setelah 5 tahun (Permenkes 13/2025 Ps.180)">
              <Select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
                {Object.entries(APPLICATION_TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </Field>
            <Field label="Profesi yang Diajukan" required>
              <Select value={form.profession_id} onChange={(e) => setForm((f) => ({ ...f, profession_id: e.target.value }))}>
                <option value="">- Pilih Profesi -</option>
                {professions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
            <Field label="Periode Kredensial" hint="Bila tersedia — diatur Operator/Superadmin">
              <Select value={form.period_id} onChange={(e) => setForm((f) => ({ ...f, period_id: e.target.value }))}>
                <option value="">- Otomatis / Tanpa Periode -</option>
                {periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <Field label="Motivasi / Pengantar (opsional)">
                <Textarea value={form.motivation} onChange={(e) => setForm((f) => ({ ...f, motivation: e.target.value }))}
                  placeholder="Uraikan singkat latar belakang pengajuan dan rencana pelayanan" />
              </Field>
            </div>
          </div>
          {!profile?.facility_id && (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <b>Fasilitas Kesehatan belum terisi pada profil Anda.</b> Pengajuan tanpa fasilitas tidak dapat dikirim
              (tetap dapat disimpan sebagai draft). Isi di menu <b>Profil</b> terlebih dahulu.
            </div>
          )}
        </Card>
      )}

      {/* ============ LANGKAH 1: IDENTITAS ============ */}
      {step === 1 && (
        <Card className="p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama Lengkap" required><Input value={form.identitas.full_name} onChange={(e) => updIdentitas("full_name", e.target.value)} /></Field>
            <Field label="NIK" required hint="16 digit sesuai KTP"><Input inputMode="numeric" maxLength={16} value={form.identitas.nik} onChange={(e) => updIdentitas("nik", e.target.value.replace(/\D/g, ""))} /></Field>
            <Field label="Tempat Lahir" required><Input value={form.identitas.place_of_birth} onChange={(e) => updIdentitas("place_of_birth", e.target.value)} /></Field>
            <Field label="Tanggal Lahir" required><Input type="date" value={form.identitas.date_of_birth} onChange={(e) => updIdentitas("date_of_birth", e.target.value)} /></Field>
            <Field label="Jenis Kelamin" required>
              <Select value={form.identitas.gender} onChange={(e) => updIdentitas("gender", e.target.value)}>
                <option value="">- Pilih -</option>
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </Select>
            </Field>
            <Field label="Nomor HP" required><Input inputMode="tel" value={form.identitas.phone} onChange={(e) => updIdentitas("phone", e.target.value)} /></Field>
            <Field label="Email"><Input type="email" value={form.identitas.email} onChange={(e) => updIdentitas("email", e.target.value)} /></Field>
            <div className="sm:col-span-2">
              <Field label="Alamat" required><Textarea value={form.identitas.address} onChange={(e) => updIdentitas("address", e.target.value)} className="min-h-[70px]" /></Field>
            </div>
          </div>
          <p className="mt-3 rounded-lg bg-slate-50 p-3 text-[11px] text-slate-500">
            Data identitas tersimpan pada profil Anda dan ikut menjadi bagian pengajuan.
          </p>
        </Card>
      )}

      {/* ============ LANGKAH 2: PENDIDIKAN ============ */}
      {step === 2 && (
        <Card className="p-6">
          {form.pendidikan.map((e, i) => (
            <div key={i} className="mb-4 rounded-xl border border-slate-200 p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-bold text-[#0F2E4C]">Pendidikan #{i + 1}</p>
                {form.pendidikan.length > 1 && (
                  <Button size="sm" variant="ghost" onClick={() => setForm((f) => ({ ...f, pendidikan: f.pendidikan.filter((_, j) => j !== i) }))} title="Hapus baris">
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                  </Button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Jenjang" required>
                  <Select value={e.degree} onChange={(ev) => setForm((f) => ({ ...f, pendidikan: mapRow(f.pendidikan, i, { degree: ev.target.value }) }))}>
                    {DEGREE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </Select>
                </Field>
                <Field label="Nama Institusi" required><Input value={e.institution} onChange={(ev) => setForm((f) => ({ ...f, pendidikan: mapRow(f.pendidikan, i, { institution: ev.target.value }) }))} placeholder="cth: Poltekkes Kemenkes Samarinda" /></Field>
                <Field label="Program Studi"><Input value={e.major} onChange={(ev) => setForm((f) => ({ ...f, pendidikan: mapRow(f.pendidikan, i, { major: ev.target.value }) }))} /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Tahun Masuk"><Input inputMode="numeric" maxLength={4} value={e.start_year} onChange={(ev) => setForm((f) => ({ ...f, pendidikan: mapRow(f.pendidikan, i, { start_year: ev.target.value.replace(/\D/g, "") }) }))} /></Field>
                  <Field label="Tahun Lulus" required><Input inputMode="numeric" maxLength={4} value={e.end_year} onChange={(ev) => setForm((f) => ({ ...f, pendidikan: mapRow(f.pendidikan, i, { end_year: ev.target.value.replace(/\D/g, "") }) }))} /></Field>
                </div>
                <Field label="Nomor Ijazah"><Input value={e.diploma_number} onChange={(ev) => setForm((f) => ({ ...f, pendidikan: mapRow(f.pendidikan, i, { diploma_number: ev.target.value }) }))} /></Field>
                <Field label="Tanggal Ijazah"><Input type="date" value={e.diploma_date} onChange={(ev) => setForm((f) => ({ ...f, pendidikan: mapRow(f.pendidikan, i, { diploma_date: ev.target.value }) }))} /></Field>
                <Field label="IPK / Nilai Akhir" hint="Bila dipersyaratkan"><Input value={e.gpa} onChange={(ev) => setForm((f) => ({ ...f, pendidikan: mapRow(f.pendidikan, i, { gpa: ev.target.value }) }))} /></Field>
              </div>
            </div>
          ))}
          <Button variant="outline" onClick={() => setForm((f) => ({ ...f, pendidikan: [...f.pendidikan, emptyEdu()] }))}>
            <Plus className="h-4 w-4" /> Tambah Pendidikan
          </Button>
        </Card>
      )}

      {/* ============ LANGKAH 3: STR & SIP ============ */}
      {step === 3 && (
        <Card className="p-6">
          <div className="space-y-5">
            <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-4">
              <p className="mb-3 text-sm font-bold text-[#0F2E4C]">STR — Surat Tanda Registrasi <span className="text-rose-500">*</span></p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Nomor STR" required><Input value={form.str.number} onChange={(ev) => setForm((f) => ({ ...f, str: { ...f.str, number: ev.target.value } }))} /></Field>
                <Field label="Tanggal Penerbitan" required><Input type="date" value={form.str.issue_date} onChange={(ev) => setForm((f) => ({ ...f, str: { ...f.str, issue_date: ev.target.value } }))} /></Field>
                <Field label="Masa Berlaku s.d."><Input type="date" value={form.str.expiry_date} onChange={(ev) => setForm((f) => ({ ...f, str: { ...f.str, expiry_date: ev.target.value } }))} /></Field>
                <Field label="Diterbitkan Oleh"><Input value={form.str.authority} onChange={(ev) => setForm((f) => ({ ...f, str: { ...f.str, authority: ev.target.value } }))} placeholder="cth: Konsil KTI / Konsil PPNI" /></Field>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 p-4">
              <p className="mb-3 text-sm font-bold text-[#0F2E4C]">SIP — Surat Izin Praktik <span className="font-normal text-slate-400">(bila ada)</span></p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Nomor SIP"><Input value={form.sip.number} onChange={(ev) => setForm((f) => ({ ...f, sip: { ...f.sip, number: ev.target.value } }))} /></Field>
                <Field label="Tanggal Penerbitan"><Input type="date" value={form.sip.issue_date} onChange={(ev) => setForm((f) => ({ ...f, sip: { ...f.sip, issue_date: ev.target.value } }))} /></Field>
                <Field label="Masa Berlaku s.d."><Input type="date" value={form.sip.expiry_date} onChange={(ev) => setForm((f) => ({ ...f, sip: { ...f.sip, expiry_date: ev.target.value } }))} /></Field>
                <Field label="Diterbitkan Oleh"><Input value={form.sip.authority} onChange={(ev) => setForm((f) => ({ ...f, sip: { ...f.sip, authority: ev.target.value } }))} placeholder="cth: Dinkes Kab. Kutai Kartanegara" /></Field>
              </div>
            </div>
            <p className="rounded-lg bg-slate-50 p-3 text-[11px] text-slate-500">
              Fasilitas pelayanan tempat bekerja mengikuti <b>Fasilitas Kesehatan</b> pada Profil Anda
              {profile?.facility_id ? " (sudah terisi)" : " (belum terisi — lengkapi di menu Profil)"}.
            </p>
          </div>
        </Card>
      )}

      {/* ============ LANGKAH 4: KOMPETENSI & PELATIHAN ============ */}
      {step === 4 && (
        <Card className="p-6">
          {form.pelatihan.length === 0 && (
            <p className="mb-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-4 text-center text-xs text-slate-500">
              Belum ada riwayat pelatihan. Tambahkan bila ada — pengajuan tetap dapat dikirim tanpa riwayat pelatihan.
            </p>
          )}
          {form.pelatihan.map((t, i) => (
            <div key={i} className="mb-4 rounded-xl border border-slate-200 p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-bold text-[#0F2E4C]">Kompetensi/Pelatihan #{i + 1}</p>
                <Button size="sm" variant="ghost" onClick={() => setForm((f) => ({ ...f, pelatihan: f.pelatihan.filter((_, j) => j !== i) }))} title="Hapus baris">
                  <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Nama Kompetensi / Pelatihan" required><Input value={t.name} onChange={(ev) => setForm((f) => ({ ...f, pelatihan: mapRow(f.pelatihan, i, { name: ev.target.value }) }))} /></Field>
                <Field label="Jenis">
                  <Select value={t.training_type} onChange={(ev) => setForm((f) => ({ ...f, pelatihan: mapRow(f.pelatihan, i, { training_type: ev.target.value }) }))}>
                    {TRAIN_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </Select>
                </Field>
                <Field label="Penyelenggara"><Input value={t.organizer} onChange={(ev) => setForm((f) => ({ ...f, pelatihan: mapRow(f.pelatihan, i, { organizer: ev.target.value }) }))} /></Field>
                <Field label="Nomor Sertifikat"><Input value={t.certificate_number} onChange={(ev) => setForm((f) => ({ ...f, pelatihan: mapRow(f.pelatihan, i, { certificate_number: ev.target.value }) }))} /></Field>
                <Field label="Tanggal Penerbitan"><Input type="date" value={t.issue_date} onChange={(ev) => setForm((f) => ({ ...f, pelatihan: mapRow(f.pelatihan, i, { issue_date: ev.target.value }) }))} /></Field>
                <Field label="Masa Berlaku s.d." hint="Bila ada"><Input type="date" value={t.expiry_date} onChange={(ev) => setForm((f) => ({ ...f, pelatihan: mapRow(f.pelatihan, i, { expiry_date: ev.target.value }) }))} /></Field>
              </div>
            </div>
          ))}
          <Button variant="outline" onClick={() => setForm((f) => ({ ...f, pelatihan: [...f.pelatihan, emptyTrain()] }))}>
            <Plus className="h-4 w-4" /> Tambah Kompetensi / Pelatihan
          </Button>
        </Card>
      )}

      {/* ============ LANGKAH 5: PENGALAMAN KERJA ============ */}
      {step === 5 && (
        <Card className="p-6">
          {form.pengalaman.length === 0 && (
            <p className="mb-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-4 text-center text-xs text-slate-500">
              Belum ada riwayat pekerjaan. Tambahkan bila ada.
            </p>
          )}
          {form.pengalaman.map((w, i) => (
            <div key={i} className="mb-4 rounded-xl border border-slate-200 p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-bold text-[#0F2E4C]">Pengalaman #{i + 1}</p>
                <Button size="sm" variant="ghost" onClick={() => setForm((f) => ({ ...f, pengalaman: f.pengalaman.filter((_, j) => j !== i) }))} title="Hapus baris">
                  <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Nama Fasilitas Kesehatan" required><Input value={w.facility_name} onChange={(ev) => setForm((f) => ({ ...f, pengalaman: mapRow(f.pengalaman, i, { facility_name: ev.target.value }) }))} /></Field>
                <Field label="Jabatan / Profesi" required><Input value={w.position} onChange={(ev) => setForm((f) => ({ ...f, pengalaman: mapRow(f.pengalaman, i, { position: ev.target.value }) }))} /></Field>
                <Field label="Unit Kerja"><Input value={w.unit} onChange={(ev) => setForm((f) => ({ ...f, pengalaman: mapRow(f.pengalaman, i, { unit: ev.target.value }) }))} /></Field>
                <Field label="Status Pekerjaan">
                  <Select value={w.employment_status} onChange={(ev) => setForm((f) => ({ ...f, pengalaman: mapRow(f.pengalaman, i, { employment_status: ev.target.value }) }))}>
                    {EMP_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </Select>
                </Field>
                <Field label="Tanggal Mulai"><Input type="date" value={w.start_date} onChange={(ev) => setForm((f) => ({ ...f, pengalaman: mapRow(f.pengalaman, i, { start_date: ev.target.value }) }))} /></Field>
                <Field label="Tanggal Selesai" hint="Kosongkan bila masih bekerja"><Input type="date" value={w.end_date} onChange={(ev) => setForm((f) => ({ ...f, pengalaman: mapRow(f.pengalaman, i, { end_date: ev.target.value }) }))} /></Field>
              </div>
            </div>
          ))}
          <Button variant="outline" onClick={() => setForm((f) => ({ ...f, pengalaman: [...f.pengalaman, emptyWork()] }))}>
            <Plus className="h-4 w-4" /> Tambah Pengalaman Kerja
          </Button>
        </Card>
      )}

      {/* ============ LANGKAH 6: FOTO 4×6 ============ */}
      {step === 6 && (
        <Card className="p-6">
          <PhotoUpload4x6 uid={user.id} initialPath={form.foto_path}
            onUploaded={(path) => setForm((f) => ({ ...f, foto_path: path }))} />
        </Card>
      )}

      {/* ============ LANGKAH 7: RINGKASAN & PERNYATAAN ============ */}
      {step === 7 && (
        <div className="space-y-5">
          <Card className="p-5">
            <h3 className="mb-3 font-bold text-[#0F2E4C]">Ringkasan Pengajuan</h3>
            <dl className="grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
              <RingRow label="Jenis" value={APPLICATION_TYPE_LABEL[form.type as keyof typeof APPLICATION_TYPE_LABEL]} />
              <RingRow label="Profesi" value={professions.find((p) => p.id === form.profession_id)?.name} />
              <RingRow label="Nama" value={form.identitas.full_name} />
              <RingRow label="NIK" value={form.identitas.nik} />
              <RingRow label="Jumlah Pendidikan" value={String(form.pendidikan.length)} />
              <RingRow label="Nomor STR" value={form.str.number} />
              <RingRow label="Nomor SIP" value={form.sip.number || "—"} />
              <RingRow label="Riwayat Pelatihan" value={`${form.pelatihan.length} entri`} />
              <RingRow label="Riwayat Kerja" value={`${form.pengalaman.length} entri`} />
              <RingRow label="Foto 4×6" value={form.foto_path ? "Sudah diunggah" : "Belum"} />
            </dl>
            {appNumber && <p className="mt-3 rounded-lg bg-teal-50 p-2.5 text-xs text-teal-800">Nomor pengajuan: <b>{appNumber}</b></p>}
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 font-bold text-[#0F2E4C]">Pernyataan Kebenaran Data</h3>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <input type="checkbox" checked={form.pernyataan} onChange={(e) => setForm((f) => ({ ...f, pernyataan: e.target.checked }))}
                className="mt-0.5 h-4 w-4 accent-teal-700" />
              <span className="text-xs leading-relaxed text-slate-600">
                Saya menyatakan bahwa <b>seluruh data yang saya isikan benar dan dapat dipertanggungjawabkan</b>.
                Saya memahami bahwa pengajuan kredensial berbasis data terstruktur — apabila di kemudian hari ditemukan
                ketidaksesuaian data, pengajuan dapat dibatalkan sesuai ketentuan yang berlaku.
              </span>
            </label>
          </Card>
        </div>
      )}

      {/* Validasi langkah aktif */}
      {stepError && (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">{stepError}</p>
      )}

      {/* Navigasi wizard */}
      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          {step > 0 && (
            <Button variant="outline" onClick={() => setStep((s) => s - 1)} disabled={saving !== null}>
              <ArrowLeft className="h-4 w-4" /> Sebelumnya
            </Button>
          )}
          {step < STEPS.length - 1 && (
            <Button onClick={() => { if (!stepError) setStep((s) => s + 1); }} disabled={saving !== null || !!stepError}>
              Selanjutnya <ArrowRight className="h-4 w-4" />
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {/* Simpan draft: hanya untuk pengajuan baru / draft */}
          {!isPerbaikan && (
            <Button variant="outline" loading={saving === "draft"} disabled={saving !== null} onClick={() => save(false)}>
              <Save className="h-4 w-4" /> Simpan Draft
            </Button>
          )}
          <Button
            loading={saving === "kirim"} disabled={saving !== null}
            onClick={() => save(true)}
            title={isPerbaikan ? "Perbarui data dan kirim ulang pengajuan" : "Kirim pengajuan ke Operator Dinkes"}>
            <Send className="h-4 w-4" /> {isPerbaikan ? "Perbarui Data & Kirim Ulang" : "Kirim Pengajuan"}
          </Button>
          <span className="self-end text-[11px] text-slate-400">Data tersimpan ke server Supabase.</span>
        </div>
      </div>
    </div>
  );
}

function RingRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between gap-3 border-b border-slate-100 py-1.5">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="truncate text-right font-semibold text-slate-700">{value || "-"}</dd>
    </div>
  );
}

export default function AsesiPengajuanBaruPage() {
  return (
    <Suspense fallback={<Spinner label="Memuat..." />}>
      <Wizard />
    </Suspense>
  );
}
