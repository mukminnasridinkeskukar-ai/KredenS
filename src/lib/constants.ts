import type { ApplicationStatus, UserRole } from "./types";

export const APP_NAME = "KREDENS Kukar";
export const APP_FULL_NAME = "Kredensial Tenaga Medis dan Tenaga Kesehatan Kabupaten Kutai Kartanegara";
export const APP_ORG = "Dinas Kesehatan Kabupaten Kutai Kartanegara";

export const ROLE_HOME: Record<UserRole, string> = {
  superadmin: "/superadmin",
  operator: "/operator",
  kepala_puskesmas: "/kepala-puskesmas",
  asesor: "/asesor",
  asesi: "/asesi",
};

export const ROLE_LABEL: Record<UserRole, string> = {
  superadmin: "Superadmin",
  operator: "Operator Dinkes",
  kepala_puskesmas: "Kepala Puskesmas",
  asesor: "Asesor",
  asesi: "Asesi",
};

export const APPLICATION_STATUS_LABEL: Record<ApplicationStatus, string> = {
  draft: "Draft",
  diajukan: "Diajukan",
  menunggu_verifikasi: "Menunggu Verifikasi",
  dalam_pemeriksaan: "Dalam Pemeriksaan",
  perlu_perbaikan: "Perlu Perbaikan",
  terverifikasi: "Terverifikasi",
  menunggu_penilaian: "Menunggu Penilaian",
  dalam_penilaian: "Dalam Penilaian",
  menunggu_rekomendasi: "Menunggu Rekomendasi",
  menunggu_persetujuan: "Menunggu Persetujuan",
  disetujui: "Disetujui",
  ditolak: "Ditolak",
  selesai: "Selesai",
  rekredensial: "Rekredensial",
};

export const APPLICATION_STATUS_TONE: Record<ApplicationStatus, string> = {
  draft: "bg-slate-100 text-slate-700 border-slate-200",
  diajukan: "bg-sky-50 text-sky-700 border-sky-200",
  menunggu_verifikasi: "bg-amber-50 text-amber-700 border-amber-200",
  dalam_pemeriksaan: "bg-indigo-50 text-indigo-700 border-indigo-200",
  perlu_perbaikan: "bg-orange-50 text-orange-700 border-orange-200",
  terverifikasi: "bg-teal-50 text-teal-700 border-teal-200",
  menunggu_penilaian: "bg-violet-50 text-violet-700 border-violet-200",
  dalam_penilaian: "bg-purple-50 text-purple-700 border-purple-200",
  menunggu_rekomendasi: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200",
  menunggu_persetujuan: "bg-cyan-50 text-cyan-700 border-cyan-200",
  disetujui: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ditolak: "bg-rose-50 text-rose-700 border-rose-200",
  selesai: "bg-green-100 text-green-800 border-green-200",
  rekredensial: "bg-blue-50 text-blue-700 border-blue-200",
};

export const APPLICATION_TYPE_LABEL: Record<string, string> = {
  kredensial_awal: "Kredensial Awal",
  rekredensial: "Rekredensial",
  penambahan_kewenangan: "Penambahan Kewenangan Klinis",
};

export const DOC_TYPE_OPTIONS = [
  { value: "str", label: "STR (Surat Tanda Registrasi)" },
  { value: "sip", label: "SIP (Surat Izin Praktik)" },
  { value: "ijazah", label: "Ijazah / Sertifikat Profesi" },
  { value: "skp", label: "Bukti SKP (untuk Rekredensial)" },
  { value: "kesehatan", label: "Surat Keterangan Sehat" },
  { value: "sk_penugasan", label: "SK Penugasan dari Fasilitas" },
  { value: "rekomendasi_faskes", label: "Surat Rekomendasi Fasilitas Kesehatan" },
  { value: "ktp", label: "KTP" },
  { value: "foto", label: "Pas Foto" },
  { value: "pengalaman", label: "Bukti Riwayat Pekerjaan" },
  { value: "lainnya", label: "Dokumen Lainnya" },
];

export const DOC_STATUS_LABEL: Record<string, string> = {
  menunggu: "Menunggu Verifikasi",
  terverifikasi: "Terverifikasi",
  perlu_perbaikan: "Perlu Perbaikan",
  ditolak: "Ditolak",
};

export const DOC_STATUS_TONE: Record<string, string> = {
  menunggu: "bg-amber-50 text-amber-700 border-amber-200",
  terverifikasi: "bg-emerald-50 text-emerald-700 border-emerald-200",
  perlu_perbaikan: "bg-orange-50 text-orange-700 border-orange-200",
  ditolak: "bg-rose-50 text-rose-700 border-rose-200",
};

export const EVALUATION_STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  dikirim: "Dikirim",
  dikoreksi: "Dikoreksi (Perlu Revisi)",
};

export const RECOMMENDATION_LABEL: Record<string, string> = {
  setuju: "Setuju",
  setuju_dengan_catatan: "Setuju dengan Catatan",
  tidak_setuju: "Tidak Setuju",
};

export const LOGBOOK_STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  dikirim: "Dikirim untuk Verifikasi",
  terverifikasi: "Terverifikasi",
  revisi: "Perlu Revisi",
  ditolak: "Ditolak",
};

export const LOGBOOK_STATUS_TONE: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700 border-slate-200",
  dikirim: "bg-sky-50 text-sky-700 border-sky-200",
  terverifikasi: "bg-emerald-50 text-emerald-700 border-emerald-200",
  revisi: "bg-orange-50 text-orange-700 border-orange-200",
  ditolak: "bg-rose-50 text-rose-700 border-rose-200",
};

export const SCHEDULE_TYPE_LABEL: Record<string, string> = {
  pengajuan: "Pengajuan",
  pemeriksaan_administrasi: "Pemeriksaan Administrasi",
  penilaian: "Penilaian",
  kredensialing: "Kredensialing",
  lainnya: "Lainnya",
};

export const SCHEDULE_STATUS_LABEL: Record<string, string> = {
  terjadwal: "Terjadwal",
  berlangsung: "Berlangsung",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};

export const SCHEDULE_STATUS_TONE: Record<string, string> = {
  terjadwal: "bg-sky-50 text-sky-700 border-sky-200",
  berlangsung: "bg-emerald-50 text-emerald-700 border-emerald-200",
  selesai: "bg-slate-100 text-slate-600 border-slate-200",
  dibatalkan: "bg-rose-50 text-rose-700 border-rose-200",
};

export const EMPLOYMENT_STATUS_OPTIONS = [
  "PNS", "PPPK", "CPNS", "Tenaga Kontrak", "Honorer", "TNI/Polri", "Lainnya",
];

export const EDUCATION_OPTIONS = [
  "D3", "D4", "S1", "Profesi", "S2", "S3",
];

// ---------------- Profesi & Fasilitas (formulir registrasi & profil) ----------------
export const PROFESSION_CATEGORY_LABEL: Record<string, string> = {
  tenaga_medis: "Tenaga Medis",
  tenaga_kesehatan: "Tenaga Kesehatan",
};

/** Jenis fasilitas kesehatan — urutan tampil pada pilihan; label tidak menyimpan enum. */
export const FACILITY_TYPE_LABEL: Record<string, string> = {
  puskesmas: "Puskesmas",
  rumah_sakit: "Rumah Sakit",
  klinik: "Klinik",
  apotek: "Apotek",
  praktik_mandiri: "Tempat Praktik Mandiri",
  balai_kesehatan: "Balai Kesehatan / Platkes",
  dinas_kesehatan: "Dinas Kesehatan",
  lainnya: "Lainnya",
};
export const FACILITY_TYPE_ORDER = [
  "puskesmas", "rumah_sakit", "klinik", "apotek", "praktik_mandiri", "balai_kesehatan", "dinas_kesehatan", "lainnya",
];
export function facilityTypeLabel(type: string): string {
  return FACILITY_TYPE_LABEL[type] ?? (type ? type.replace(/_/g, " ") : "-");
}

// ---------------- Sidebar per role ----------------
export interface MenuItem {
  href: string;
  label: string;
  icon: string;
  exact?: boolean;
}

export const SIDEBAR_MENUS: Record<UserRole, MenuItem[]> = {
  superadmin: [
    { href: "/superadmin", label: "Dashboard", icon: "layout", exact: true },
    { href: "/superadmin/pengguna", label: "Manajemen Pengguna", icon: "users" },
    { href: "/superadmin/fasilitas", label: "Fasilitas Kesehatan", icon: "building" },
    { href: "/superadmin/profesi", label: "Profesi", icon: "stethoscope" },
    { href: "/superadmin/pengajuan", label: "Pengajuan Kredensial", icon: "filetext" },
    { href: "/superadmin/penugasan", label: "Penugasan Tim & Asesor", icon: "usersround" },
    { href: "/superadmin/instrumen", label: "Instrumen Penilaian", icon: "clipboard" },
    { href: "/superadmin/kewenangan", label: "Kewenangan Klinis", icon: "shield" },
    { href: "/superadmin/surat", label: "Surat Penugasan Klinis", icon: "filesign" },
    { href: "/superadmin/periode", label: "Periode Kredensial", icon: "calendar" },
    { href: "/superadmin/jadwal", label: "Jadwal", icon: "clock" },
    { href: "/superadmin/pengumuman", label: "Pengumuman", icon: "megaphone" },
    { href: "/superadmin/regulasi", label: "Regulasi", icon: "scale" },
    { href: "/superadmin/pic", label: "Informasi PIC", icon: "contact" },
    { href: "/superadmin/laporan", label: "Laporan", icon: "chart" },
    { href: "/superadmin/audit", label: "Audit Log", icon: "history" },
    { href: "/superadmin/pengaturan", label: "Pengaturan Sistem", icon: "settings" },
  ],
  operator: [
    { href: "/operator", label: "Dashboard", icon: "layout", exact: true },
    { href: "/operator/pengajuan", label: "Pengajuan Kredensial", icon: "filetext" },
    { href: "/operator/penugasan", label: "Penugasan Tim & Asesor", icon: "usersround" },
    { href: "/operator/evaluasi", label: "Hasil Penilaian Asesor", icon: "clipboard" },
    { href: "/operator/jadwal", label: "Jadwal", icon: "clock" },
    { href: "/operator/laporan", label: "Laporan", icon: "chart" },
  ],
  kepala_puskesmas: [
    { href: "/kepala-puskesmas", label: "Dashboard", icon: "layout", exact: true },
    { href: "/kepala-puskesmas/penetapan", label: "Penetapan Kewenangan", icon: "shield" },
    { href: "/kepala-puskesmas/tenaga", label: "Tenaga Kesehatan Unit", icon: "users" },
    { href: "/kepala-puskesmas/pengajuan", label: "Status Pengajuan", icon: "filetext" },
    { href: "/kepala-puskesmas/kewenangan", label: "Kewenangan Klinis Unit", icon: "shield" },
    { href: "/kepala-puskesmas/surat", label: "Surat Penugasan", icon: "filesign" },
    { href: "/kepala-puskesmas/logbook", label: "Logbook Unit", icon: "book" },
    { href: "/kepala-puskesmas/jadwal", label: "Jadwal", icon: "clock" },
    { href: "/kepala-puskesmas/laporan", label: "Laporan Unit", icon: "chart" },
  ],
  asesor: [
    { href: "/asesor", label: "Dashboard", icon: "layout", exact: true },
    { href: "/asesor/penugasan", label: "Penugasan Penilaian", icon: "clipboard" },
    { href: "/asesor/riwayat", label: "Riwayat Penilaian", icon: "history" },
    { href: "/asesor/jadwal", label: "Jadwal", icon: "clock" },
  ],
  asesi: [
    { href: "/asesi", label: "Dashboard", icon: "layout", exact: true },
    { href: "/asesi/profil", label: "Profil", icon: "user" },
    { href: "/asesi/jadwal", label: "Jadwal Kredensial", icon: "clock" },
    { href: "/asesi/pengajuan", label: "Pengajuan Kredensial", icon: "filetext" },
    { href: "/asesi/kredensialing", label: "Kredensialing", icon: "stethoscope" },
    { href: "/asesi/surat-penugasan", label: "Surat Penugasan", icon: "filesign" },
    { href: "/asesi/kewenangan-klinis", label: "Rincian Kewenangan Klinis", icon: "shield" },
    { href: "/asesi/logbook", label: "Logbook Kewenangan", icon: "book" },
  ],
};

// Alur proses kredensial untuk landing page (bagian 7 spesifikasi)
export const FLOW_STEPS = [
  "Registrasi akun Asesi",
  "Melengkapi profil dan data profesi",
  "Membuat pengajuan kredensial",
  "Mengunggah dokumen persyaratan",
  "Validasi kelengkapan awal oleh sistem",
  "Pemeriksaan administrasi oleh Operator",
  "Penugasan 3 Asesor untuk setiap Asesi",
  "Pemeriksaan dan tindak lanjut Operator",
  "Penugasan Asesor sesuai profesi",
  "Penilaian kompetensi oleh Asesor",
  "Rekomendasi kewenangan klinis",
  "Persetujuan melalui proses berwenang",
  "Penetapan kewenangan klinis oleh pimpinan Puskesmas",
  "Penerbitan surat penugasan klinis",
  "Pemantauan rincian kewenangan klinis",
  "Pengisian logbook kewenangan",
  "Pemantauan oleh Operator dan pihak berwenang",
  "Pengingat rekredensial sesuai ketentuan",
];

export const REQUIREMENTS = [
  "Foto profil terbaru berwarna",
  "Scan STR aktif (Surat Tanda Registrasi)",
  "Scan SIP aktif (Surat Izin Praktik) — sesuai Permenkes 13/2025 berlaku 5 tahun",
  "Ijazah dan sertifikat profesi",
  "Surat rekomendasi dari Fasilitas Pelayanan Kesehatan tempat bertugas",
  "SK Penugasan / bukti status kepegawaian",
  "Surat keterangan sehat",
  "Bukti SKP untuk pengajuan rekredensial (Permenkes 13/2025 Pasal 180 ayat 6)",
  "Bukti riwayat pekerjaan yang relevan",
];
