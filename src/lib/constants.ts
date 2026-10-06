// ============================================================
// Konstanta & label KREDENS
// ============================================================

export const APP_NAME = 'KREDENS'
/**
 * Versi aplikasi — tampil di sidebar & halaman login.
 * Naikkan setiap batch fitur agar mudah memastikan build yang
 * berjalan di Vercel sudah memuat perubahan terbaru.
 * 1.0 = rilis produksi pertama: tanpa info akun demo, pendaftaran
 *       + verifikasi akun, template kewenangan klinis per profesi,
 *       unggah massal oleh superadmin.
 */
export const APP_VERSI = '1.0'
export const APP_FULL_NAME =
  'Tata Kelola Kredensial Tenaga Medis dan Tenaga Kesehatan Kabupaten Kutai Kartanegara'

export const ROLES = [
  'ASESI',
  'ASESOR',
  'OPERATOR_KREDENSIAL',
  'KETUA_TIM_KREDENSIAL',
  'MITRA_BESTARI',
  'PIMPINAN_FASYANKES',
  'KEPALA_DINAS_KESEHATAN',
  'SUPERADMIN',
] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<string, string> = {
  ASESI: 'Asesi',
  ASESOR: 'Asesor',
  OPERATOR_KREDENSIAL: 'Operator Kredensial',
  KETUA_TIM_KREDENSIAL: 'Ketua Tim Kredensial',
  MITRA_BESTARI: 'Mitra Bestari',
  PIMPINAN_FASYANKES: 'Pimpinan Fasyankes',
  KEPALA_DINAS_KESEHATAN: 'Kepala Dinas Kesehatan',
  SUPERADMIN: 'Superadmin',
}

/** Role yang boleh mendaftar sendiri (akan diverifikasi operator). */
export const ROLE_DAFTAR_MANDIRI = ['ASESI', 'ASESOR', 'PIMPINAN_FASYANKES'] as const

export const PENGAJUAN_STATUS = [
  'DRAFT',
  'DIAJUKAN',
  'VERIFIKASI',
  'PENILAIAN_TIM',
  'REKOMENDASI_TIM',
  'KETETAPAN_KADIS',
  'SURAT_PENUGASAN',
  'SELESAI',
] as const
export type PengajuanStatus = (typeof PENGAJUAN_STATUS)[number]

export const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draf',
  DIAJUKAN: 'Diajukan',
  VERIFIKASI: 'Verifikasi Operator',
  PENILAIAN_TIM: 'Penilaian Tim',
  REKOMENDASI_TIM: 'Rekomendasi Tim',
  KETETAPAN_KADIS: 'Ketetapan Kadis',
  SURAT_PENUGASAN: 'Surat Penugasan',
  SELESAI: 'Selesai',
}

export const STATUS_COLORS: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  DIAJUKAN: 'bg-amber-50 text-amber-700 border-amber-200',
  VERIFIKASI: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  PENILAIAN_TIM: 'bg-violet-50 text-violet-700 border-violet-200',
  REKOMENDASI_TIM: 'bg-teal-50 text-teal-700 border-teal-200',
  KETETAPAN_KADIS: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SURAT_PENUGASAN: 'bg-lime-50 text-lime-700 border-lime-200',
  SELESAI: 'bg-green-100 text-green-800 border-green-300',
}

// alur urutan untuk timeline
export const STATUS_ORDER: Record<string, number> = {
  DRAFT: 0,
  DIAJUKAN: 1,
  VERIFIKASI: 2,
  PENILAIAN_TIM: 3,
  REKOMENDASI_TIM: 4,
  KETETAPAN_KADIS: 5,
  SURAT_PENUGASAN: 6,
  SELESAI: 7,
}

// Kode Diminta (Asesi) - sheet RINCIAN KEWENANGAN KLINIS
export const KODE_DIMINTA: Record<string, string> = {
  '1': 'Kompeten sepenuhnya',
  '2': 'Memerlukan supervisi',
  '3': 'Tidak dimintakan kewenangannya karena di luar kompetensi',
  '4': 'Tidak dimintakan kewenangannya karena fasilitas tidak tersedia',
}

// Kode Rekomendasi (Tim Kredensial/Mitra Bestari)
export const KODE_REKOMENDASI: Record<string, string> = {
  '1': 'Disetujui berwenang penuh',
  '2': 'Disetujui di bawah supervisi',
  '3': 'Tidak disetujui karena belum memenuhi kompetensinya',
  '4': 'Tidak disetujui karena fasilitas tidak tersedia',
}

export const KEPUTUSAN_TIM_LABELS: Record<string, string> = {
  DIREKOMENDASIKAN: 'Direkomendasikan',
  DIREKOMENDASIKAN_DENGAN_CATATAN: 'Direkomendasikan dengan catatan',
  TIDAK_DIREKOMENDASIKAN: 'Tidak direkomendasikan',
  DILANJUTKAN: 'Kewenangan dilanjutkan',
  DITAMBAH: 'Kewenangan ditambah',
  DIKURANGI: 'Kewenangan dikurangi',
  DIBEKUKAN: 'Kewenangan dibekukan untuk waktu tertentu',
  DIUBAH: 'Kewenangan diubah/dimodifikasi',
  DIAKHIRI: 'Kewenangan klinis diakhiri',
}

export const JENIS_PENGAJUAN_LABELS: Record<string, string> = {
  KREDENSIAL: 'Kredensial',
  REKREDENSIAL: 'Rekredensial',
}

export const JADWAL_TAHAP: Record<string, string> = {
  TELAAH_BERKAS: 'Telaah Berkas',
  ASESMEN: 'Asesmen',
  PENILAIAN_LAPANGAN: 'Penilaian Lapangan',
  REKOMENDASI: 'Rekomendasi Tim',
  KETETAPAN: 'Ketetapan Kewenangan',
}

export const JADWAL_STATUS: Record<string, string> = {
  TERJADWAL: 'Terjadwal',
  SELESAI: 'Selesai',
  DIBATALKAN: 'Dibatalkan',
}

export const JENIS_PROFESI = [
  'Dokter',
  'Dokter Gigi',
  'Perawat',
  'Bidan',
  'Apoteker',
  'Nutritionis',
  'Sanitarian',
  'Ahli Teknologi Laboratorium Medik',
  'Ahli Radiologi',
  'Ahli Fisioterapi',
  'Ahli Okupasi Terapi',
  'Ahli Nutrisi',
  'Psikolog Klinis',
] as const

export const LEVEL_KOMPETENSI = ['Ahli Pertama', 'Ahli Muda', 'Ahli Madya', 'Ahli Utama'] as const

export const STATUS_KEPEGAWAIAN = [
  'PNS',
  'PPPK',
  'Honorer',
  'Kontrak',
  'Tetap Non ASN',
] as const

export const JENIS_KELAMIN = ['Laki-laki', 'Perempuan'] as const

// Daftar kode kewenangan klinis (contoh terdaftar; kelola via Dinkes)
export const DAFTAR_KEWENANGAN_REF = [
  { kode: 'MED-001', nama: 'Penanganan kasus emergensi dasar (BHD)' },
  { kode: 'MED-002', nama: 'Diagnosis dan tata laksana hipertensi' },
  { kode: 'MED-003', nama: 'Diagnosis dan tata laksana diabetes melitus tipe 2' },
  { kode: 'MED-004', nama: 'Tata laksana penyakit iskepada jantung' },
  { kode: 'MED-005', nama: 'Asma dan penyakit paru obstruktif kronis' },
  { kode: 'MED-006', nama: 'Pelayanan kesehatan ibu hamil standar' },
  { kode: 'MED-007', nama: 'Pelayanan persalinan normal (APN)' },
  { kode: 'MED-008', nama: 'Pelayanan kesehatan bayi dan anak standar' },
  { kode: 'MED-009', nama: 'Deteksi dini dan tata laksana TBC' },
  { kode: 'MED-010', nama: 'Perawatan luka dan perawatan luka kronis' },
  { kode: 'MED-011', nama: 'Pelayanan kesehatan jiwa tingkat pertama' },
  { kode: 'MED-012', nama: 'Pelayanan kedokteran gigi dasar (odontektomi)' },
]
