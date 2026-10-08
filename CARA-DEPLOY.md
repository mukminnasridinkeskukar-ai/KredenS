# CARA UPLOAD KREDENS KE GITHUB & DEPLOY KE VERCEL

Panduan ini untuk pemula. Ikuti pelan-pelan, satu per satu.
Total waktu: sekitar 15 menit.

---

## BAGIAN 1 — UPLOAD KE GITHUB

### Langkah 1: Ekstrak file ZIP ini
1. Klik kanan file `KREDENS-github.zip` → **Extract All / Ekstrak Semua**.
2. Akan muncul folder bernama `kredens` yang berisi banyak file.

### Langkah 2: Buat repositori baru di GitHub
1. Buka browser, masuk ke **https://github.com** (daftar/log in dulu bila belum punya akun).
2. Klik tombol **+** di pojok kanan atas → pilih **New repository**.
3. Isi:
   - Repository name: `kredens`
   - Pilih **Private** (disarankan, karena berisi data pegawai).
4. Klik **Create repository**.

### Langkah 3: Unggah semua file
1. Di halaman repositori yang baru dibuat, cari tulisan
   **"uploading an existing file"** (link biru) → klik.
2. Buka folder `kredens` hasil ekstraksi tadi.
3. **Seleksi SEMUA isinya** (Ctrl+A di dalam folder), lalu **seret (drag)**
   semuanya ke area unggah di browser.
   - Penting: yang diseret adalah ISI folder `kredens`, bukan foldernya,
     dan bukan file ZIP-nya.
   - Jika diminta izin menampilkan file tersembunyi (mis. `.gitignore`),
     pilih "tampilkan juga" / biarkan ikut terunggah.
4. Tunggu sampai semua file selesai diunggah (bisa beberapa menit,
   ada ratusan file kecil).
5. Di bawah, isi *Commit message* dengan: `KREDENS versi awal`
6. Klik tombol hijau **Commit changes**.

✅ Selesai Bagian 1. Kode Anda sekarang ada di GitHub.

---

## BAGIAN 2 — BUAT DATABASE DI NEON

1. Buka **https://neon.tech** → **Sign Up** (gratis, bisa pakai akun GitHub).
2. Klik **Create Project**:
   - Project name: `kredens`
   - Region: **Singapore**
3. Setelah jadi, cari panel **Connection Details** (atau menu **Dashboard → Connect**).
4. Salin *connection string* yang bentuknya seperti ini
   (klik tombol copy, simpan dulu di Notepad):

   ```
   postgresql://namauser:password@ep-something-123.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```

✅ Selesai Bagian 2. Anda sudah punya alamat database.

---

## BAGIAN 3 — DEPLOY DI VERCEL

### Langkah 1: Import proyek
1. Buka **https://vercel.com** → **Sign Up / Log in dengan GitHub**.
2. Klik **Add New → Project**.
3. Cari repositori `kredens` → klik **Import**.

### Langkah 2: Isi Environment Variables
Sebelum menekan Deploy, buka bagian **Environment Variables**,
lalu tambahkan 3 baris ini:

| Name | Value |
|------|-------|
| `DATABASE_URL` | tempel connection string Neon dari Bagian 2 |
| `NEXTAUTH_SECRET` | tulisan acak panjang, contoh di bawah |
| `NEXTAUTH_URL` | `https://kredens.vercel.app` (ganti sesuai nama project Anda) |

**Cara membuat NEXTAUTH_SECRET:** buka https://generate-secret.vercel.app/32
lalu copy hasilnya dan tempel sebagai value.

### Langkah 3: Deploy
1. Klik tombol **Deploy**.
2. Tunggu 2–5 menit sampai muncul tulisan **Congratulations!**.
3. Klik **Continue to Dashboard → Visit** — aplikasi KREDENS Anda sudah online!

### Langkah 4: Isi database (sekali saja, ±1 menit)
1. Di browser, buka alamat aplikasi Anda ditambah `/api/setup`,
   contoh: `https://kredens.vercel.app/api/setup`
2. Tunggu sampai muncul tulisan `"ok": true` (artinya tabel + akun demo
   sudah dibuat otomatis di database Neon).
3. Selesai — tidak perlu menginstal apa pun di komputer.

> Catatan: halaman login juga bisa langsung dipakai — percobaan login
> pertama akan menyiapkan database secara otomatis (agak lambat ±10–30
> detik pada percobaan pertama, itu normal).

---

## BAGIAN 4 — MASUK KE APLIKASI

Akun demo bawaan (kata sandi semua akun: **kredens123**).
Seluruh 7 peran sudah memiliki modul yang berfungsi penuh.

> Tulis email persis seperti di tabel — semuanya berakhiran **@kredens.go.id**
> (bukan @kredens.kukar.go.id).

| Email | Peran | Menu utama setelah masuk |
|-------|-------|--------------------------|
| asesi@kredens.go.id | Asesi | Pengajuan, Biodata, Kredensialing, SPK & RKK, Jadwal |
| operator@kredens.go.id | Operator Kredensial | Verifikasi Berkas (+ penetapan 3 asesor), Kelola Jadwal |
| asesor@kredens.go.id | Asesor | Penilaian Kewenangan (hanya pengajuan yang ditugaskan) |
| mitra@kredens.go.id | Mitra Bestari | Penilaian Kewenangan |
| ketuatim@kredens.go.id | Ketua Tim Kredensial | Rekomendasi Tim |
| kadis@kredens.go.id | Kepala Dinas Kesehatan | Rekomendasi & Ketetapan |
| pimpinan@kredens.go.id | Pimpinan Fasyankes | Surat Penugasan Klinis (SPK) |
| superadmin@kredens.go.id | Superadmin | Template Kewenangan (unggah massal CSV) |
| calon.asesor@kredens.go.id | (contoh pendaftaran mandiri, status Menunggu Verifikasi) | Masuk sebagai operator → Verifikasi Akun → Aktifkan |

**Akun Superadmin (akses penuh):**
Superadmin adalah peran dengan kendali tertinggi di KREDENS:
- **Semua data**: seluruh pengajuan pada semua tahap (termasuk draf) lewat menu
  **Semua Pengajuan**, rincian lengkap tiap pengajuan, serta membuka modul staf
  mana pun (Verifikasi Berkas, Penilaian, Rekomendasi Tim, Ketetapan Kadis,
  SPK, Jadwal).
- **Semua akun**: verifikasi & nonaktifkan/aktifkan, ubah peran, ubah data,
  reset kata sandi, dan hapus akun lewat menu **Kelola Akun**.
- **Template Kewenangan**: menambah kewenangan untuk profesi lain (Apoteker,
  Sanitarian, dll.) melalui unggah massal CSV.
- Database baru: akun ini otomatis dibuat saat setup pertama.
- Database lama (sebelum pembaruan ini): akun otomatis dibuat juga saat
  aplikasi versi baru pertama kali diakses. Bila belum muncul, jalankan
  sekali file **sql/superadmin-neon.sql** di Neon Console → SQL Editor.

**Alur penugasan tiga asesor (sejak pembaruan ini):**
Saat Operator menyatakan berkas **lengkap** ( Lolos Verifikasi — Lanjut ke
Penilaian Tim), aplikasi mewajibkan Operator memilih **tepat tiga Asesor**
dari daftar asesor aktif. Hanya ketiga asesor tersebut yang dapat membuka
lembar penilaian dan mengisi kode rekomendasi pada pengajuan itu; asesor
lain tidak melihatnya di menu Penilaian. Mitra Bestari dan Ketua Tim tetap
melihat seluruh pengajuan tahap penilaian seperti sebelumnya. Tabel baru
`PenugasanAsesor` dibuat otomatis oleh bootstrap pada deployment lama —
tidak ada perintah SQL tambahan yang perlu dijalankan.

**Pendaftaran akun baru (tanpa bantuan admin):**
Orang yang belum punya akun dapat mendaftar sendiri lewat tombol **Daftar Akun**
di halaman masuk (memilih peran Asesi / Asesor / Pimpinan Fasyankes).
Akun baru **aktif setelah Operator Kredensial memverifikasinya** lewat menu
**Verifikasi Akun**.

**Cara mencoba alur lengkap (opsional):**
Masuk sebagai asesi → buka **Pengajuan** → ajukan salah satu draf.
Lalu bergantian masuk dengan akun lain: operator memverifikasi berkas,
asesor & mitra mengisi penilaian, ketua tim membuat rekomendasi,
kadis menerbitkan surat ketetapan, pimpinan menerbitkan SPK.
Setiap tahap otomatis terlihat di timeline asesi.

> Keamanan: setelah online, segera ganti kata sandi tiap akun
> lewat menu **Akun Saya → Keamanan**.

---

## MASALAH UMUM (TROUBLESHOOTING)

**1. Deploy gagal / error saat build di Vercel**
- Pastikan 3 Environment Variables sudah terisi dengan benar
  (tanpa spasi berlebih, tanpa tanda kutip).
- Buka tab **Deployments** → klik deployment merah → baca **Build Logs**
  → bagian merahnya biasanya menyebut variabel mana yang salah.

**2. Halaman login muncul tapi tidak bisa masuk**
- Pastikan `NEXTAUTH_URL` sama persis dengan alamat situs Anda
  (mis. `https://kredens.vercel.app`, tanpa garis miring di akhir).
- Pastikan `NEXTAUTH_SECRET` sudah diisi.

**3. Login gagal 401 / "Email atau kata sandi tidak sesuai" padahal kata sandi benar**
- Database kemungkinan belum terisi. Buka `https://alamat-anda.vercel.app/api/setup`
  sampai muncul `"ok": true`, lalu coba login lagi.
- Pastikan email ditulis persis: `asesi@kredens.go.id` (bukan yang lain)
  dan kata sandi `kredens123` (huruf kecil semua).
- Setelah mengubah Environment Variables di Vercel, lakukan **Redeploy**
  (tab Deployments → titik tiga → Redeploy) agar pengaturan baru aktif.

**4. Ingin memperbarui aplikasi nanti**
- Ubah file di GitHub (edit langsung di web, atau unggah ulang file yang berubah)
  → Vercel otomatis deploy ulang dalam ~1 menit.

**5. Build gagal di Vercel — "exited with 1"**
Pesan `Command ... exited with 1` hanyalah baris terakhir; penyebab sesungguhnya
tertulis beberapa baris di atasnya. Langkah pemeriksaan, berurutan:

- **Gunakan ZIP versi terbaru.** ZIP KREDENS v1.1 (dengan fitur Logbook) sudah
  menyertakan `scripts/vercel-build.mjs` yang mengurus `prisma generate` +
  `next build` secara otomatis. Skrip versi lama yang tertinggal di repo dapat
  membuat build gagal — pastikan file `scripts/vercel-build.mjs` di repo adalah
  versi dari ZIP terbaru (timpa file lama).
- **Bersihkan file lama saat mengunggah versi baru.** GitHub Desktop *tidak*
  menghapus file yang tidak ada lagi di ZIP baru. Cara aman: hapus seluruh isi
  folder repo, lalu salin isi ZIP terbaru (isi folder `kredens/` ke **akar**
  repo), commit, push.
- **Pastikan struktur repo benar**: `package.json`, `src/`, `prisma/`,
  `scripts/` harus berada di **akar repo**, bukan di dalam subfolder `kredens/`.
  Bila berada di subfolder, isi **Root Directory** pada Vercel → Settings →
  General dengan nama subfolder tersebut.
- **Environment Variables** (Settings → Environment Variables) wajib berisi:
  `DATABASE_URL` (URL PostgreSQL Neon), `NEXTAUTH_SECRET`, dan `NEXTAUTH_URL`
  (= alamat situs persis, tanpa garis miring di akhir).
- **Baca log yang sebenarnya**: tab Deployments → klik deployment merah →
  Build Logs; gulir ke atas dari baris `exited with 1` dan cari baris berisi
  kata `Error` / `error` — itulah penyebabnya.
- Build terverifikasi pada kode v1.1: `prisma generate --schema
  prisma/schema.postgres.prisma` + `next build` berjalan tanpa error (semua
  rute, termasuk Logbook, terdaftar).

**6. Pembaruan versi 1.2 (unggah dokumen SPK/RKK + tempat kerja)**
- Fitur baru: unggah pindaian SPK (pimpinan fasyankes) & RKK (ketua tim) yang dapat
  diunduh asesi; tempat kerja asesi berupa pilihan fasyankes yang dikelola Superadmin
  dan terhubung ke akun pimpinan fasyankes.
- Tidak ada SQL manual: tabel & kolom baru (TempatKerja, DokumenPengajuan,
  tempatKerjaId) dibuat OTOMATIS oleh bootstrap saat deployment baru diakses pertama
  kali; data lama (teks tempat kerja/instansi) dimigrasikan otomatis ke daftar
  TempatKerja.
- Langkah pembaruan tetap sama: unggah isi ZIP terbaru ke GitHub (hapus file lama yang
  sudah tidak ada), pastikan Redeploy berjalan, selesai.

**7. Setelah update: halaman error "Server Components render" (di console browser
muncul `An error occurred in the Server Components render... A digest property...`)**
- Penyebab: struktur database belum lengkap untuk versi baru — tabel/kolom baru
  (mis. v1.2: `TempatKerja`, `DokumenPengajuan`, `tempatKerjaId`) belum terpasang di
  Neon, sedangkan pengguna membuka aplikasi memakai sesi lama (tanpa login ulang,
  yang dulu menjadi pemicu pembuatan struktur otomatis).
- **Solusi cepat (tanpa deploy ulang):** buka
  `https://alamat-anda.vercel.app/api/setup` satu kali di peramban. Halaman ini
  membuat seluruh tabel/kolom yang kurang secara otomatis (idempoten — aman dibuka
  berulang). Bila responsnya `"ok": true`, aplikasi sudah sehat kembali.
- **Solusi permanen:** gunakan ZIP v1.2.1 (atau lebih baru). Versi ini menambahkan
  `src/instrumentation.ts` sehingga struktur database disiapkan otomatis SETIAP kali
  server start, sebelum halaman mana pun dilayani — sehingga kasus serupa tidak
  terulang pada pembaruan versi berikutnya.
- Cara membaca kode galat: angka `digest` (mis. `3237281317`) tampil pada layar error
  dan di console; sebutkan angka tersebut saat melapor agar mudah dicari di log
  Vercel (tab Deployments → Runtime Logs).

**8. Pembaruan versi 1.2.2 — platform lebih cepat saat "bangun tidur"**
- Pemeriksaan struktur database saat server menyala diringkas menjadi **1 kueri
  saja** (sebelumnya ±38 perintah DDL dijalankan ulang di setiap cold start).
  Caranya: tabel penanda `_kredens_meta` menyimpan versi struktur yang sudah
  terpasang; bila cocok, bootstrap langsung dilewati. Tabel ini dibuat otomatis
  pada akses pertama setelah pembaruan — tanpa SQL manual.
- Akibatnya akses PERTAMA setelah server/DB sepi (idle) menjadi lebih cepat,
  karena "bangun tidur" tidak lagi dihambat puluhan pemeriksaan DDL lintas region.
- **Pemulihan paksa:** bila suatu saat struktur database dicurigai rusak/kurang
  (mis. tabel terhapus tanpa sengaja), buka sekali:
  `https://alamat-anda/api/setup?force=1` — penanda dihapus, seluruh struktur
  diperiksa ulang dan dilengkapi otomatis (idempoten, aman).
- Peringatan *"The middleware file convention is deprecated"* pada build log
  dirapikan: file `src/middleware.ts` kini bernama `src/proxy.ts` (konvensi
  resmi Next.js 16). Perilaku guard login tidak berubah.
- Saran pengaturan agar makin cepat (dilakukan di dashboard, tanpa kode):
  1) Vercel → Settings → Functions → **Function Region: Singapore (sgp1)** lalu
  Redeploy (samakan dengan region database Neon Anda, mis. Singapore);
  2) gunakan **pooled connection string** Neon pada `DATABASE_URL`
  (host bertambah `-pooler`, tambahkan `&pgbouncer=true` di ujungnya).
- **Perbaikan tampilan SPK/RKK pada versi ini:** daftar SPK pimpinan fasyankes
  kini menampilkan kolom status "Dokumen SPK" (Terunggah / Belum diunggah);
  tombol unggah berada di halaman detail pengajuan (klik **Proses**); dan
  Superadmin kini dapat melihat & mengunduh seluruh dokumen pindaian (SPK dan
  RKK) dari menu **Semua Pengajuan -> rincian pengajuan**.

**9. Pembaruan versi 1.2.3 — perbaikan "Build Failed: bun run build exited with 1"**
- **Penyebab terverifikasi:** saat mengunggah ZIP v1.2.2 ke GitHub lewat web,
  file lama `src/middleware.ts` dari versi sebelumnya TIDAK ikut terhapus
  (unggah lewat web GitHub hanya menambah/mengganti, tidak pernah menghapus).
  Repo menjadi memiliki `middleware.ts` + `proxy.ts` sekaligus, dan Next.js 16
  menolak membangun dengan pesan:
  `Error: Both middleware file ... and proxy file ... are detected`.
- **Perbaikan permanen di GitHub (disarankan):** buka repo GitHub → folder
  `src` → klik file `middleware.ts` → ikon titik tiga (…) kanan atas →
  **Delete file** → Commit changes. Vercel otomatis deploy ulang ±1 menit.
- **Pengaman otomatis (sudah ada di ZIP v1.2.3):** `scripts/vercel-build.mjs`
  kini mendeteksi dan menghapus file sisa `middleware.ts`/`middleware.js`
  secara otomatis sebelum build, dengan peringatan di Build Logs — jadi build
  tidak akan gagal karena bentrok ini lagi walau file lama masih tertinggal.
- **`vercel.json` baru (masuk ZIP v1.2.3):**
  1) Build Command resmi menjadi `node scripts/vercel-build.mjs` — tidak perlu
     lagi mengisi Build Command manual di dashboard (biarkan kosong);
  2) Region fungsi server **otomatis Singapore (sin1)** — sama dengan region
     database Neon, membuat respons lebih cepat tanpa pengaturan manual.
- Urutan pembaruan: unggah isi ZIP v1.2.3 ke GitHub (timpa file yang berubah,
  hapus `src/middleware.ts` bila masih ada) → tunggu deploy → selesai.

**10. Pembaruan versi 1.2.4 — panel "Dokumen Pindaian Masuk" untuk Superadmin**
- Halaman **Semua Pengajuan** superadmin kini memiliki:
  1) kolom **Dokumen** pada tabel — badge `SPK` / `RKK` hijau-biru untuk pengajuan
     yang pindaianya sudah terunggah (tanpa perlu membuka rincian); dan
  2) panel **Dokumen Pindaian Masuk (SPK & RKK)** — seluruh pindaian yang masuk
     dari seluruh pengajuan, urut terbaru, lengkap dengan kode pengajuan, nama
     asesi, status, dan tombol **Lihat/Unduh** langsung (10 terbaru; jumlah
     seluruhnya tertera pada badge).
- Alur pimpinan fasyankes & asesi tidak berubah: daftar pimpinan tetap
  menampilkan kolom "Dokumen SPK", tombol unggah tetap di halaman detail
  (klik **Proses**), dan asesi tetap mengunduh dari menu **SPK dan RKK**.
- Cara pembaruan sama seperti biasa: timpa file yang berubah di GitHub dengan
  isi ZIP terbaru → commit → Vercel deploy ulang otomatis.

**11. Pembaruan versi 1.2.5 — diagnosis mandiri saat ada galat setelah deploy**
- Halaman galat aplikasi kini menampilkan **tautan pemulihan langsung**: buka
  `/api/setup`; bila tertulis `ok: false`, buka `/api/setup?force=1` sekali
  sampai muncul `ok: true`, lalu login kembali — selain kode galat yang sudah
  ditampilkan sebelumnya.
- `/api/setup` kini melaporkan penyebab teknis bila penyiapan database gagal:
  field **`galatBootstrap`** (pada `ok: false`) atau **`catatan`** (pada
  `ok: true`, bila sebagian pengisian data gagal). Cukup salin-tempel pesan
  tersebut saat melapor — tidak perlu membaca log server.
- Bootstrap diperkuat: penanda struktur database kini disimpan **setelah
  seluruh tabel dibuat dan sebelum pengisian data demo**, sehingga kegagalan
  pengisian data tidak lagi (a) membuat halaman crash karena struktur kurang,
  maupun (b) memicu pengulangan seluruh DDL pada setiap server menyala. Tiap
  langkah pengisian data dijaga sendiri-sendiri — satu langkah gagal tidak
  menggagalkan langkah lainnya.
- Bila galat masih muncul setelah langkah pemulihan: Vercel → tab
  **Deployments** → pilih deployment terbaru → **Runtime Logs** → cari baris
  `[bootstrap]` atau `Error`, salin dan laporkan beserta kode galatnya.


**12. Pembaruan versi 1.2.6 — /api/setup kini menyebutkan penyebab koneksi gagal**
- Laporan `/api/setup` diperinci sehingga tidak lagi berhenti pada
  `"akun: -1"` tanpa alasan. Bila database tidak terhubung, JSON kini memuat:
  1) **`konfigurasiDb`** — benar atau tidaknya `DATABASE_URL` terbaca sebagai
     Postgres, beserta URL tersamar tanpa kredensial
     (mis. `postgresql://***@ep-xxx-pooler.ap-southeast-1.aws.neon.tech/neondb`);
  2) **`galatKoneksi`** — pesan asli kueri yang gagal (mis. kredensial salah,
     host tidak ditemukan, tabel belum ada);
  3) **`penyebab`** + **`pesan`** — ringkasan dan langkah perbaikan yang
     disusun otomatis sesuai kasusnya.
- Tiga kasus yang dibedakan:
  - `DATABASE_URL` kosong / bukan `postgresql://` → langkah mengisi env var di
    Vercel **lalu WAJIB Redeploy** — perubahan Environment Variables tidak
    berlaku pada deployment yang sedang berjalan;
  - env terbaca tetapi kueri gagal → periksa project Neon aktif, kredensial,
    dan host; bila pesan menyebut tabel tidak ada, buka `/api/setup?force=1`;
  - database terhubung tetapi masih kosong → buka `/api/setup?force=1` sekali.
- Pada server produksi, bila `DATABASE_URL` tidak terbaca sebagai Postgres,
  bootstrap kini MENCATAT penyebabnya (sebelumnya dilewati diam-diam) sehingga
  field `galatBootstrap` ikut muncul pada laporan.
- Protokol diagnosis tetap sama: buka `/api/setup` → salin seluruh JSON-nya.
- **Penting**: pastikan file `vercel.json` ikut terunggah di GitHub (ada pada
  akar ZIP). Tanpa file itu, Vercel memakai build command bawaan `package.json`
  yang menghasilkan keluaran *standalone* khusus sandbox — build dapat gagal,
  dan region Singapore (sin1) tidak aktif. Cek di GitHub: berkas
  `vercel.json`, `src/proxy.ts`, dan `scripts/vercel-build.mjs` harus terlihat.
