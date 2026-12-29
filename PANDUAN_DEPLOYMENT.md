# PANDUAN DEPLOYMENT — KREDENS Kukar

Panduan lengkap menyebarkan platform dengan arsitektur **GitHub + Cloudflare Pages + Supabase**.
Ikuti urutan bab secara berurutan. Estimasi waktu: 30–45 menit.

---

## 1. Siapkan Proyek Supabase

1. Buka [supabase.com](https://supabase.com) → **New project**.
   - Nama: `kredens-kukar`, region terdekat (Singapore), simpan password database.
2. **Cara cepat (disarankan untuk proyek baru):** buka **SQL Editor** → paste seluruh isi
   `supabase/INSTALL_LENGKAP.sql` → **Run**. Satu file berisi semuanya: 31 tabel + RLS +
   trigger + bucket storage + seed data + pengamanan hasil audit (003 sudah terintegrasi).
3. **Cara bertahap (untuk proyek yang sudah berjalan):**
   - Jalankan `supabase/migrations/001_init_kredens_kukar.sql` → **Run**
     (tabel, RLS awal, trigger, bucket storage, seed).
   - **WAJIB**: jalankan `supabase/migrations/003_security_hardening.sql` → **Run**
     (perbaikan keamanan hasil audit: eskalasi role registrasi, scope penyimpanan,
     guard penetapan, RPC penetapan atomik). Idempotent — aman dijalankan ulang.
   - **WAJIB (perbaikan login & role)**: jalankan
     `supabase/migrations/005_fix_auth_login_rls.sql` → **Run**
     (kolom `user_roles.updated_at`, trigger `touch_updated_at` defensif, pemulihan
     GRANT standar Supabase, policy RLS tabel autentikasi, perbaikan akun superadmin).
     Idempotent — aman dijalankan ulang.
   - **Verifikasi**: jalankan `supabase/migrations/006_diagnose_auth.sql` → **Run**
     (read-only; setiap catatan `[D*] MASALAH` menunjuk bagian 005 yang memperbaikinya).
   - **WAJIB (registrasi mandiri)**: jalankan
     `supabase/migrations/007_registration_hardening.sql` → **Run**
     (trigger registrasi tahan data kosong — penyebab 500 "Database error saving new user" —
     pesan duplikasi NIK/username yang jelas, dan audit log untuk tabel profiles).
   - **WAJIB (perbaikan Tambah Jadwal & fasilitas)**: jalankan
     `supabase/migrations/013_schedule_trigger_fix.sql` → **Run**
     (memperbaiki fungsi notify_schedule_change yang gagal kompilasi — penyebab
     error 400 saat Tambah Jadwal — dan melengkapi kolom facility_users.updated_at
     yang membuat penyimpanan penugasan fasilitas gagal. Wajib untuk database
     yang sudah berjalan). Idempotent, tidak menyentuh data.
   - **WAJIB (penugasan 3 Asesor)**: jalankan
     `supabase/migrations/012_assesor_team.sql` → **Run**
     (konsep final 1 Asesi dinilai tepat 3 Asesor: guard maksimal 3 asesor aktif
     + wajib akun ber-role Asesor, Operator Dinkes menjadi pengelola administratif
     yang melihat/memproses seluruh pengajuan, RPC status penugasan per pengajuan.
     Data penugasan operator LAMA tetap tersimpan sebagai riwayat).
   - **WAJIB (perbaikan unggah foto/dokumen)**: jalankan
     `supabase/migrations/011_storage_owner_fix.sql` → **Run**
     (memperbaiki fungsi storage_owner_of — versi lama melempar error UUID pada
     path file sehingga SEMUA upload Storage gagal deterministik. Wajib untuk
     database yang sudah berjalan). Idempotent, tanpa menyentuh data.
   - **WAJIB (formulir terstruktur)**: jalankan
     `supabase/migrations/010_structured_application.sql` → **Run**
     (kolom formulir pengajuan terstruktur: nomor/tanggal ijazah, IPK, unit kerja,
     snapshot `form_data`, tabel `training_records` + RLS, dan perbaikan policy
     update pengajuan agar pemohon dapat MENGIRIM (draft→diajukan). TANPA ini
     formulir pengajuan baru tidak dapat menyimpan data). Idempotent — tidak
     mengubah/menghapus data historis apa pun.
   - **WAJIB (performa)**: jalankan
     `supabase/migrations/009_performance_optimization.sql` → **Run**
     (index pola query aktual, policy RLS SELECT dengan initplan caching — semantik
     keamanan identik, dan RPC agregasi dashboard `superadmin_overview()` /
     `app_status_counts()`. TANPA ini dashboard Superadmin/Operator akan menampilkan
     pesan gagal statistik). Idempotent — aman dijalankan ulang, tidak mengubah
     hak akses, role, maupun data.
   > Pada database yang SUDAH berjalan (produksi): jalankan 003, 005, dan 009 tanpa
   > mengubah data apa pun. Berisi `CREATE OR REPLACE`, `DROP/CREATE POLICY`
   > (semantik sama), `CREATE INDEX IF NOT EXISTS`, `GRANT` standar, dan
   > `ALTER TABLE ADD COLUMN IF NOT EXISTS` saja.
4. *(Opsional, hanya untuk pengujian)* Jalankan `supabase/migrations/002_demo_data_optional.sql`
   untuk akun demo semua role (password `Kredens#2026`). **Jangan di produksi.**
   (002 sudah disesuaikan: role demo ditetapkan eksplisit server-side.)
4. **Authentication → Providers → Email**: NONAKTIFKAN **"Confirm email"**
   (registrasi username tanpa email konfirmasi). Biarkan opsi lain default.
   Disarankan juga **Authentication → Policies** → minimum password length **8**.
5. Ambil kredensial: **Project Settings → API**
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon / publishable key` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role key` → **JANGAN pernah dipasang di frontend** (hanya dipakai otomatis oleh Edge Function).

### 1.1 Deploy Edge Function (WAJIB untuk manajemen akun)

Fitur **Buat Akun / Reset Password / Nonaktifkan / Hapus akun** memerlukan Edge Function.
Dua cara:

**Cara A — CLI (disarankan):**
```bash
npm install -g supabase
supabase login
supabase link --project-ref <PROJECT_REF>        # lihat Project Settings -> General
supabase functions deploy admin-user-actions
```

**Cara B — tanpa CLI:** gunakan GitHub Actions atau deploy manual melalui dashboard
(Edge Functions → Create → salin isi `supabase/functions/admin-user-actions/index.ts`).
Kunci `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` terisi otomatis di lingkungan Functions.

> Jika Edge Function belum dideploy, menu Pengguna menampilkan peringatan yang jelas;
> data tetap dapat dilihat dan role tetap dapat diubah.

### 1.2 Verifikasi Storage

SQL migration sudah membuat bucket privat `documents`, `profile-photos`, `letters`
beserta kebijakan aksesnya. Cek di **Storage** — pastikan ketiganya bertanda **Private**.

## 2. Push Source Code ke GitHub

```bash
cd kredens-kukar
git init
git add .
git commit -m "KREDENS Kukar v1.0 — platform kredensial tenaga medis & kesehatan"
git branch -M main
git remote add origin https://github.com/<organisasi>/kredens-kukar.git
git push -u origin main
```

> Repository GitHub adalah satu-satunya repository frontend (sesuai ketentuan arsitektur).
> `.env.local` sengaja di-ignore — kredensial tidak pernah masuk repository.

## 3. Deploy ke Cloudflare Pages

1. Dashboard Cloudflare → **Workers & Pages → Create → Pages → Connect to Git** → pilih repo.
2. Konfigurasi build:
   - **Framework preset:** `None` (static export — jangan pilih preset Next.js serverless)
   - **Build command:** `npx next build`
   - **Build output directory:** `out`
   - **Production branch:** `main`
   - **Node.js version:** sudah otomatis dari file `.node-version` / `.nvmrc` (22) yang ada di repo.
     Alternatif: environment variable `NODE_VERSION` = `22`. **Next 16 menolak Node < 20.9 —
     tanpa pin ini build gagal dan pages.dev menampilkan 404.**
3. **Environment variables** (Production *dan* Preview):

   | Variabel | Nilai |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | URL proyek Supabase |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | kunci anon/publishable |
   | `NEXT_PUBLIC_APP_URL` | URL final (cth: `https://kredens.kukarkab.go.id`) |

4. **Save and Deploy.** Build pertama ± 1–2 menit (static export — cepat & murah di CDN).
5. *(Opsional)* **Custom domain**: Pages → Custom domains → tambahkan
   `kredens.kukarkab.go.id` dan ikuti instruksi DNS.

### Catatan teknis Cloudflare Pages

- Aplikasi adalah **static export** (folder `out/`) — tidak perlu adapter/Worker tambahan,
  semua logika backend berjalan di Supabase dengan RLS sebagai tembok keamanan.
- Kunci anon aman dipublikasikan: seluruh proteksi data dilakukan **di database (RLS)**,
  bukan di aplikasi.
- Setiap `git push` ke `main` otomatis memicu build ulang (CI/CD bawaan Pages).

## 4. Konfigurasi Awal Aplikasi (Superadmin)

1. Buat akun superadmin pertama:
   - **Cara A (disarankan — langsung via SQL, tanpa registrasi web):** buka file
     `supabase/buat_superadmin.sql`, ubah `p_username`, `p_password`, `p_full_name` pada blok
     PENGATURAN, lalu paste seluruhnya ke **SQL Editor → Run**. Skrip membuat akun auth
     (password bcrypt), profil, identitas email, dan role `superadmin` sekaligus; idempotent.
     Login dengan username + password tersebut. **Segera ganti password** (menu Profil).
     ```
     p_username  text := 'superadmin';
     p_password  text := 'GantiPassword#2026';
     p_full_name text := 'Administrator KREDENS Kukar';
     ```
   - **Cara B:** registrasi akun pertama di halaman **Registrasi** (role bawaan `asesi`), lalu
     angkat role-nya di SQL Editor:
     ```sql
     update public.user_roles set role='superadmin', is_active = true
     where role='asesi' and user_id = (select id from public.profiles where username='<username-anda>');
     ```
   - **Cara C (hanya pengujian):** jalankan `002_demo_data_optional.sql` untuk akun
     `superadmin.demo` (password `Kredens#2026`) — jangan di produksi.
   - Prasyarat semua cara: **Authentication → Providers → Email → "Confirm email" dinonaktifkan**.
2. Login → menu **Pengaturan Sistem**: periksa `Jumlah Operator per Pengajuan` (bawaan 3),
   `Pejabat Penetap Kewenangan Klinis` (bawaan: Kepala Puskesmas sesuai Permenkes 13/2025).
3. Database yang sudah berjalan (dibuat sebelum migration 004): jalankan berurutan
   `supabase/migrations/004a_register_profesi_puskesmas.sql` lalu
   `supabase/migrations/004b_fasilitas_non_puskesmas.sql` (22 profesi ber-STR/SIP, 32 Puskesmas
   resmi Kukar, jenis fasilitas klinik/apotek/praktik mandiri/balai kesehatan/Dinkes, trigger
   registrasi + STR/SIP). Proyek baru yang memakai `INSTALL_LENGKAP.sql` sudah memuat semuanya.
4. Menu **Fasilitas Kesehatan**: 32 Puskesmas sudah terisi (nama sesuai situs Dinkes Kukar;
   5 baris bertanda `[?]` kecamatannya masih inferensi — periksa). Tambahkan unit konkret
   klinik/apotek/balai kesehatan lewat formulir atau **Import CSV**
   (`supabase/template_fasilitas.csv`; kolom `code;name;type;sub_district;address;phone`).
5. Menu **Informasi PIC**: isi kontak resmi pengelola.
6. Menu **Pengguna → Buat Akun**: buat akun Operator, Kepala Puskesmas, dan Asesor
   (semua akun staff wajib dibuat di sini, bukan melalui registrasi mandiri).
7. Menu **Regulasi**: data awal sudah berisi 4 regulasi terverifikasi; perbarui bila ada perubahan.

## 5. PWA (Instalasi Aplikasi)

- Android/Chrome/Edge: tombol **Install KREDENS** muncul otomatis di landing page
  dan header dashboard (mendukung `beforeinstallprompt`).
- iOS/iPadOS: tombol menampilkan panduan **Add to Home Screen** via Safari.
- Windows/macOS: ikon instalasi pada address bar Chrome/Edge.
- Service worker melakukan caching aset statis; **data kredensial tidak pernah di-cache**
  sebagai sumber kebenaran. Saat offline muncul halaman `offline.html` + indikator kuning.
- **PENTING**: setiap rilis yang mengubah tampilan/aset, naikkan nilai `VERSION` di
  `public/sw.js` agar cache lama di perangkat pengguna terhapus otomatis.

## 6. Checklist Pasca-Deployment

- [ ] Registrasi asesi baru berhasil & profil otomatis dibuat
- [ ] Login 5 role mengarah ke dashboard masing-masing
- [ ] Alur pengajuan → verifikasi → penilaian → penetapan → surat → logbook berjalan
- [ ] Sistem menolak transisi status ilegal (coba ubah status acak sebagai operator)
- [ ] Operator ketiga ditolak bila tim sudah 3 orang
- [ ] Asesor hanya melihat asesi yang ditugaskan (uji akses URL langsung)
- [ ] Kepala Puskesmas tidak melihat data Puskesmas lain
- [ ] Tombol Install KREDENS berfungsi di perangkat Android
- [ ] Edge Function deploy → buat akun & reset password berfungsi
- [ ] Audit log mencatat aktivitas (menu Audit)
