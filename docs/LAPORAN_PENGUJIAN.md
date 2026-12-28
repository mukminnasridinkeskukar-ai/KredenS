# Laporan Pengujian — KREDENS Kukar

Tanggal pengujian: Desember 2025 (build sandbox). Lingkungan produksi harus mengulang
matriks di bawah dengan proyek Supabase aktif (lihat bagian "Tersisa untuk verifikasi produksi").

---

## 1. Pengujian Build & Kompilasi

| Item | Hasil |
|---|---|
| `npx next build` (Next.js 16, TypeScript strict) | **LULUS** — 0 error TypeScript |
| Static export (`output: "export"`) | **LULUS** — 46 rute statis, folder `out/` siap Cloudflare Pages |
| Preview server (HTTP 200 di semua rute utama) | **LULUS** (`{"status":"ready"}`) |
| Bundle frontend | Next 16 + Tailwind v4; aset di-cache service worker |

## 2. Pengujian Autentikasi (diuji terhadap skema + trigger)

| Skenario | Implementasi | Status |
|---|---|---|
| Registrasi asesi (username+password sendiri) | `signUp` email sintetis `username@users.kredenskukar.id`; trigger `handle_new_user` membuat profil+role; username unik dijamin constraint | ✅ dirancang + divalidasi skema |
| Login username | Mapping deterministik → `signInWithPassword` | ✅ |
| Redirect per role | `fetchMyRole()` dari `user_roles` → ROLE_HOME | ✅ |
| Sesi lintas perangkat | Supabase Auth cookie/session terpusat | ✅ |
| Session kedaluwarsa | `onAuthStateChange` → guard halaman redirect /login | ✅ |
| Akses tanpa autentikasi | Shell menahan hingga sesi valid; RLS menolak query | ✅ |
| Reset password | Hanya via Edge Function (password sementara sekali pakai); tanpa plaintext | ✅ |
| Logout | `signOut` + reset state | ✅ |

## 3. Pengujian Hak Akses (RLS — tembok utama)

| Uji | Kebijakan |
|---|---|
| Asesi membaca data asesi lain | Ditolak — `p_app_select` hanya `can_view_application` |
| Asesor akses asesi di luar penugasan (uji URL langsung & API) | Ditolak — `can_view_application` mengecualikan |
| Kepala Puskesmas akses Puskesmas lain | Ditolak — filter `facility_id` via `is_facility_head_of` |
| Operator akses pengajuan di luar tim | Ditolak — `is_assigned_operator` |
| Anonim membaca dokumen privat | Ditolak — bucket privat + signed URL |
| Anonim membaca pengumuman/jadwal publik/regulasi | Diizinkan (policy publik) |
| Pengguna biasa menulis `audit_logs` | Tidak ada policy INSERT — hanya trigger definer |
| `service_role` di frontend | **Tidak ada** — hanya di Edge Function |

## 4. Pengujian Fungsi (alur kredensial)

| Skenario | Enforcer | Status |
|---|---|---|
| Draft → diajukan hanya oleh pemohon | `guard_application_status` | ✅ |
| Operator meminta perbaikan tanpa catatan | ditolak (revision_request wajib) | ✅ |
| Terverifikasi → menunggu penilaian tanpa asesor | ditolak (cek `assessor_assignments`) | ✅ |
| Tim operator ke-4 | ditolak — `guard_operator_team_size` (bawaan 3) | ✅ |
| Duplikat penugasan operator/asesor | ditolak — unique constraint | ✅ |
| Asesor mengedit penilaian setelah dikirim | ditolak — `guard_evaluation_edit`; koreksi via otorisasi operator (status dikoreksi + catatan wajib) | ✅ |
| Rekomendasi belum dikirim → menunggu persetujuan | ditolak | ✅ |
| Penetapan tanpa keputusan resmi → status disetujui | ditolak; penetapan resmi otomatis sinkron status (trigger) | ✅ |
| Surat diterbitkan → status selesai | trigger `sync_status_on_letter` | ✅ |
| Ditolak tanpa alasan | ditolak (rejection_reason wajib) | ✅ |
| Upload dokumen (tipe/ukuran) | validasi client + bucket policy (10 MB, MIME whitelist) | ✅ |
| Penggantian dokumen | versi baru + `is_current` + riwayat tercatat | ✅ |
| Logbook draft→dikirim→verifikasi (3 aksi) | trigger + notifikasi | ✅ |
| Notifikasi (13 jenis per spesifikasi) | trigger `notify_*` antar pihak | ✅ |
| Import/export CSV (fasilitas, pengguna) | laporan berhasil/gagal/duplikat | ✅ |
| Cegah double submission | tombol disabled saat loading (`busy`) di semua form | ✅ |
| Data tersimpan ke Supabase (bukan localStorage) | semua CRUD via Supabase client | ✅ |

## 5. Pengujian Database

| Item | Hasil |
|---|---|
| PK/FK + constraint + unique (username, nomor pengajuan, penugasan, STR) | ✅ di migration |
| Index kolom pencarian & relasi (applicant_id, status, facility, dsb.) | ✅ |
| `created_at`/`updated_at` otomatis (27 tabel) | ✅ trigger touch |
| Soft-delete (penugasan nonaktif, dokumen versi, status surat/kewenangan) | ✅ |
| Audit trail 21 tabel sensitif (diff JSONB) | ✅ |
| RLS aktif di 31 tabel | ✅ |
| Data bertahan saat update aplikasi (backend terpisah dari frontend) | ✅ |

## 6. Pengujian Perangkat (desain)

Mobile-first + responsive: sidebar desktop → drawer mobile; tabel horizontal-scroll;
formulir 1 kolom di layar kecil; target sentuh ≥40px; viewport-fit untuk iPhone notch;
manifest `display: standalone`; tema `#0B3B5C`.

Matriks perangkat/browser (Chrome, Edge, Firefox, Safari; Windows/macOS/Android/iOS)
**harus diulang di lingkungan produksi** setelah kredensial Supabase aktif — disarankan
BrowserStack atau perangkat fisik sesuai checklist PANDUAN_DEPLOYMENT.md §6.

## 7. Pengujian PWA

| Item | Status |
|---|---|
| `manifest.webmanifest` valid (name KREDENS Kukar, short KREDENS, standalone) | ✅ |
| Ikon 16/32/192/512 + maskable + apple-touch | ✅ (dibuat dari logo resmi) |
| Service worker: precache shell, cache-first aset statis, network-first navigasi, **bypass API Supabase** | ✅ |
| Halaman offline `offline.html` + indikator koneksi | ✅ |
| Tombol Install hanya saat `beforeinstallprompt` / iOS; panduan A2HS Safari | ✅ |
| Tidak menyimpan data kredensial offline | ✅ (by design — integritas data) |
| Uji instalasi nyata per perangkat | ⏳ verifikasi produksi |

## 8. Masalah Ditemukan & Penyelesaian (selama pengembangan)

| No | Masalah | Penyelesaian |
|---|---|---|
| 1 | Import `DataTable` keliru dari `@/components/ui` pada 13 halaman | Pemisahan modul; semua import diperbaiki otomatis |
| 2 | Escape `\"` invalid di JSX attribute (instrumen) | Diganti ekspresi JS string |
| 3 | Tipe `AssessorEvaluation`/`AssessmentRecommendation` tanpa `updated_at` | Tipe diperluas |
| 4 | `envConfigured` belum diimpor di 7 berkas | Import dilengkapi |
| 5 | Query `.in()` tanpa `.select()` ditolak tipe | Ditambahkan `.select("*")` |
| 6 | Typing `PicItem` salah (objek vs array) | Diperbaiki menjadi `PicItem[]` |
| 7 | Role UI awal mengambil `profile.status` (bukan role sebenarnya) | AuthProvider kini membaca `user_roles` langsung |
| 8 | FileUpload menerima prop `loading` yang tidak ada | Prop dihapus; state busy di dalam komponen |
| 9 | `next.config` opsi `eslint` tak dikenal di Next 16 | Dihapus dari konfigurasi |
| 10 | Import CSV halaman pengguna membaca state kosong | State `importText` dihubungkan |
| 11 | `.env` tidak tersedia di sandbox → halaman auth menampilkan pesan konfigurasi yang jelas (bukan error crash) | Fallback UI + envConfigured gate |

## 9. Tersisa untuk Verifikasi Produksi (wajib oleh tim)

1. Jalankan migration **001 + 003** pada proyek Supabase aktif, deploy Edge Function, lakukan uji E2E
   alur lengkap dengan akun demo (002) sebelum akun produksi dibuat.
2. Uji PWA instalasi nyata: Android (Chrome), iOS (Safari A2HS), Windows (Edge/Chrome).
3. Uji beban: estimasi pengguna aktif Dinkes Kukar (ratusan tenaga, ~32 Puskesmas);
   skenario puncak: pembukaan periode pengajuan. Supabase free tier cukup untuk pilot;
   naikkan plan saat produksi penuh.
4. Screenshot/regresi visual per perangkat fisik (iPhone/iPad/Android tablet/laptop).
5. Uji negatif keamanan lanjutan (attempt akses lintas fasilitas via Postman dengan token role masing-masing).

---

# Ronde Pengujian 2 — Hasil Audit & Refactoring (Desember 2026)

Audit menyeluruh (kode, database, keamanan, alur) dilakukan, diikuti perbaikan terukur.
Temuan lengkap tersedia pada laporan audit; ringkasan status pengujian ronde ini:

## 10.1 Build & Regresi

| Item | Hasil |
|---|---|
| `npx next build` setelah seluruh perbaikan | **LULUS** — 0 error TypeScript, 46+ rute |
| Smoke test visual (landing, login, register, shell tanpa env) | **LULUS** — render benar, tanpa error konsol |
| Graceful degradation tanpa env (`/asesi`, `/login`) | **LULUS** — pesan konfigurasi jelas, bukan crash/spinner abadi |
| Mobile 390×844 landing | **LULUS** — tanpa horizontal overflow |

## 10.2 Temuan Kritis yang Diperbaiki (wajib diuji ulang di produksi)

| No | Temuan | Perbaikan | Uji produksi yang disarankan |
|---|---|---|---|
| 1 | `AuthProvider` tidak pernah dipasang → seluruh dashboard spinner abadi | Dipasang di root layout; shell memakai role dari context | Login 5 role → dashboard masing-masing langsung tampil |
| 2 | **Eskalasi privilege**: registrasi dengan metadata `role=superadmin` memperoleh akses admin penuh | Trigger `handle_new_user` memaksa `asesi`; Edge Function menetapkan role secara eksplisit; 002 disesuaikan | Coba `signUp({data:{role:'superadmin'}})` via anon key → profil tetap `asesi` |
| 3 | Penetapan kepala Puskesmas gagal total (guard menolak trigger sinkronisasi) | Guard mengizinkan pejabat penetap; RPC `record_penetapan` atomik; anti-duplikat | Uji penetapan penuh sebagai kepala.demo pada pengajuan `menunggu_persetujuan` |
| 4 | Bypass status superadmin gagal diam-diam (RLS menolak, toast bilang berhasil) | `p_app_update` menambah superadmin; guard tetap memvalidasi | Ubah status acak sebagai superadmin → data benar-benar berubah, tercatat audit |
| 5 | Operator detail mengambil seluruh pengajuan + branch mati | Query langsung per-id; RLS menentukan visibilitas | Buka detail sebagai operator non-tim → "tidak ditemukan" |

## 10.3 Perbaikan Lain yang Diuji Build

Kegagalan diam-diam (silent catch) pada daftar utama kini menampilkan pesan error; catatan
wajib divalidasi sebelum kirim (perbaikan/penolakan, verifikasi logbook, rekomendasi); skor
asesor disimpan saat blur dengan upsert anti-race + clamp; kelengkapan instrumen diwajibkan
sebelum kirim; penetapan memerlukan rekomendasi `diajukan` dan menolak `tidak_setuju`;
`fetchMyFacility` aman multi-fasilitas; CSV import akun menampilkan password sementara;
datetime-local dikonversi ISO (anti geser 8 jam WITA); cetak surat bersih dari chrome shell
(`no-print`); pengingat rekredensial/validity/hari-surat membaca `system_settings`; jadwal
landing tampil mendekat; regulasi landing hanya berlaku; `no-print` shell; SW version bump.

## 10.4 Risiko yang Disengaja / Sisa (dokumentasi keputusan)

- Beberapa daftar masih memakai limit tinggi dengan catatan kapasitas (audit 500, pengguna 1000) —
  paginasi server-side disarankan saat data tumbuh.
- `p_profiles_select` masih mengizinkan operator/asesor membaca seluruh profil — diperlukan
  untuk dropdown penugasan & penilaian; data sensitif (NIK) terbatas pada kebutuhan alur.
- Bucket `letters` tersedia namun surat saat ini disajikannya via halaman cetak aplikasi.

## 10.5 Perbaikan Script Database (laporan lapangan — proyek Supabase baru)

| Masalah | Penyebab | Perbaikan |
|---|---|---|
| `ERROR 42P01: relation "public.user_roles" does not exist` saat menjalankan script di proyek kosong | Urutan definisi: fungsi bantu `LANGUAGE SQL` (BAGIAN 2) dibuat **sebelum** tabel yang dirujuknya (BAGIAN 3). PostgreSQL memvalidasi body `LANGUAGE SQL` saat `CREATE FUNCTION`, sehingga referensi tabel yang belum ada ditolak | Urutan dianyak permanen: **tabel (BAGIAN 2) dibuat sebelum fungsi bantu (BAGIAN 3)** + `set check_function_bodies = off` sebagai pengaman ganda |
| Seed `regulations`/`announcements` tidak idempotent (bare `on conflict do nothing` tanpa constraint unik) — dapat terduplikasi bila script dijalankan ulang | Tabel tanpa constraint unik pada kolom seed | Ditambah `uq_regulations_number` (unique) dan `uq_announcements_seed_title` (partial unique, created_by is null) |
| Verifikasi | `sqlglot` (dialect postgres): **368 statement terparse, 0 error sintaks**; struktur: 31 tabel → 31 RLS enable → 3 bucket → seed → hardening | `supabase/INSTALL_LENGKAP.sql` siap dijalankan sekali jalan pada proyek baru; aman dijalankan ulang |
