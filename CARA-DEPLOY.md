# CARA UPLOAD KREDENS KE GITHUB & DEPLOY KE VERCEL

Panduan ini untuk pemula. Ikuti pelan-pelan, satu per satu.
Total waktu: sekitar 15–20 menit.

> **Deploy di Vercel gagal (Build Failed)?**
> Penyebab paling sering: file yang diunggah ke GitHub **tidak lengkap**.
> GitHub web hanya menerima **maksimal ±100 file** per satu kali seret (drag),
> sedangkan proyek ini berisi **169 file**. Lebih mudah lagi: pakai **git push**
> (tanpa batas jumlah file) — lihat **BAGIAN 1B (Cara Git)**.
>
> **KREDENS v1.0** — fitur: pendaftaran akun mandiri + verifikasi operator,
> template kewenangan klinis per profesi (Dokter, Dokter Gigi, Perawat, Bidan),
> unggah massal oleh superadmin, tanpa info akun demo.

---

## BAGIAN 1 — UPLOAD KE GITHUB (WAJIB BERTAHAP)

### Langkah 1: Ekstrak file ZIP
1. Klik kanan file `KREDENS-github.zip` → **Extract All / Ekstrak Semua**.
2. Muncul folder bernama `kredens` berisi banyak file.

### Langkah 2: Buat repositori baru di GitHub
1. Buka **https://github.com** → log in.
2. Klik tombol **+** pojok kanan atas → **New repository**.
3. Isi:
   - Repository name: `kredens`
   - Pilih **Private** (disarankan, berisi data pegawai).
4. Klik **Create repository**.

### Langkah 3A: Jika repo SUDAH pernah dibuat dan dulu gagal
Paling mudah: **hapus repo lama lalu buat ulang**, agar tidak campur file lama/baru.
(GitHub → buka repo lama → **Settings** → gulir ke bawah → **Delete this repository**.)

### Langkah 3B (Cara Git — disarankan): push seluruh 169 file sekaligus
Ekstrak ZIP → buka folder `kredens` hasil ekstrak → klik kanan → **Git Bash Here** →
jalankan satu per satu (ganti `USERNAME` dengan username GitHub Anda):

```
git init
git add .
git commit -m "KREDENS v1.0"
git branch -M main
git remote add origin https://github.com/USERNAME/kredens.git
git push -u origin main
```

Saat diminta login: Username = username GitHub; Password = **Personal Access Token**
(GitHub → Settings → Developer settings → Personal access tokens → Generate, centang `repo`),
bukan kata sandi akun.

### Langkah 3C (Cara Web): Unggah 169 file dalam 4 TAHAP
1. Di halaman repo baru, klik link **"uploading an existing file"**.
2. Biarkan halaman upload terbuka. Kita akan **menyeret 4 kali**,
   dan **semua tahap terakumulasi di halaman yang sama** SEBELUM menekan Commit.

   | Tahap | Yang diseret dari folder `kredens` | Jumlah |
   |-------|------------------------------------|--------|
   | 1 | Semua file di root (package.json, bun.lock, vercel.json, README.md, CARA-DEPLOY.md, init-neon.sql, seed-akun.sql, update-neon-v110.sql, dll.) + **folder** `prisma`, `public`, `scripts` | 27 |
   | 2 | Folder `src/components` | 66 |
   | 3 | Folder `src/app` | 64 |
   | 4 | Folder `src/lib`, `src/hooks`, `src/types`, dan file `src/middleware.ts` | 12 |

   - Seret **folder-nya langsung** (GitHub otomatis mengisi isinya).
   - File `.gitignore` dan `.env.example` mungkin tidak terlihat di
     Windows Explorer — aktifkan **View → Show → Hidden items**.
     (Kedua file ini opsional untuk deploy, tapi sebaiknya ikut.)
   - **Jangan** menyeret folder `kredens`-nya, yang diseret isinya.
   - Setelah 4 tahap, halaman upload harus memperlihatkan seluruh
     daftar file (folder `src`, `prisma`, `public`, `scripts`, dan file root).

3. Isi *Commit message*: `KREDENS versi awal` → klik **Commit changes**.

### Langkah 3D: CELIS VERIFIKASI (penting — cegah Build Failed)
Buka halaman utama repo, lalu pastikan:

- [ ] Di bawah nama branch tertulis **±169 Files** (yang penting **bukan** di bawah 160).
- [ ] `package.json` ada **di root repo** (bukan di dalam folder `kredens`).
- [ ] File ini bisa dibuka: `vercel.json`
- [ ] File ini bisa dibuka: `scripts/vercel-build.mjs`
- [ ] File ini bisa dibuka: `scripts/data-template-kewenangan.json`
- [ ] File ini bisa dibuka: `src/components/kredens/staf/asesor-picker-dialog.tsx`

Jika ada yang kurang → ulangi tahap yang terlewat (Add file → Upload files).

---

## BAGIAN 2 — BUAT DATABASE DI NEON

1. Buka **https://neon.tech** → **Sign Up** (bisa pakai akun GitHub).
2. Klik **Create Project**:
   - Project name: `kredens`
   - Region: **Singapore**
3. Buka panel **Connection Details** (Dashboard → Connect), salin
   *connection string* seperti contoh, simpan di Notepad:

   ```
   postgresql://namauser:password@ep-something-123.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```

---

## BAGIAN 3 — ISI TABEL & AKUN BAWAAN (tanpa perlu Node.js)

Aplikasi butuh tabel database, **template kewenangan klinis 4 profesi**, dan
**11 akun bawaan**. File SQL sudah disertakan di repo (dan di ZIP).

**Untuk database BARU (belum pernah diisi):**
1. Buka `init-neon.sql` → salin seluruh isinya → SQL Editor Neon → **Run**.
   (Berisi seluruh tabel + data template Dokter/Dokter Gigi/Perawat/Bidan.)
2. Buka `seed-akun.sql` → salin seluruh isinya → SQL Editor → **Run**.

**Untuk database yang SUDAH BERJALAN (pembaruan ke v1.0):**
1. Buka `update-neon-v110.sql` → salin seluruh isinya → SQL Editor → **Run**.
   (Aman diulang; menambah kolom statusAkun, tabel TemplateKewenangan,
   akun superadmin, dan data template 4 profesi tanpa menghapus data lama.)
2. Buka `seed-akun.sql` → salin seluruh isinya → SQL Editor → **Run**
   (untuk menambah akun superadmin bila belum ada).

**Cara alternatif (pakai Node.js di komputer):**

```
npx prisma db push --schema prisma/schema.postgres.prisma
npx prisma generate --schema prisma/schema.postgres.prisma
set DATABASE_URL=<connection string Neon>        (Windows CMD)
export DATABASE_URL=<connection string Neon>     (Mac/Linux)
npx tsx scripts/seed.ts
```

> Tanpa langkah ini, aplikasi tetap ter-deploy tetapi tidak bisa login
> dan halaman akan error — karena tabel/akun belum ada di database.

---

## BAGIAN 4 — DEPLOY DI VERCEL

### Langkah 1: Import proyek
1. Buka **https://vercel.com** → **Sign Up / Log in dengan GitHub**.
2. **Add New → Project** → cari repositori `kredens` → **Import**.

### Langkah 2: Isi Environment Variables
Sebelum menekan Deploy, di bagian **Environment Variables** tambahkan:

| Name | Value |
|------|-------|
| `DATABASE_URL` | connection string Neon dari Bagian 2 |
| `NEXTAUTH_SECRET` | buka https://generate-secret.vercel.app/32 lalu salin hasilnya |
| `NEXTAUTH_URL` | `https://kredens.vercel.app` (ganti sesuai nama project Anda) |

Catatan penulisan: tanpa spasi berlebih, **tanpa tanda kutip**,
`NEXTAUTH_URL` **tanpa garis miring** di akhir.

### Langkah 3: Deploy
1. Klik **Deploy**, tunggu 2–5 menit.
2. Jika sukses muncul **Congratulations!** → **Continue to Dashboard → Visit**.

**Membaca Build Logs (bila gagal):** build KREDENS kini mencetak penanda
`[KREDENS BUILD]` berurutan:

- `TAHAP 0 — PREFLIGHT` → memeriksa kelengkapan file. Bila muncul
  **"PREFLIGHT GAGAL"**, log langsung **menyebut file/folder yang kurang** —
  cukup unggah bagian yang disebut (Bagian 1), commit, selesai.
- `TAHAP 1 — PRISMA GENERATE` → menyiapkan Prisma Client PostgreSQL (Neon).
- `TAHAP 2 — NEXT BUILD` → merakit aplikasi.

Tahap terakhir yang tercetak sebelum pesan `exited with 1` adalah tahap yang
gagal — ikuti petunjuk pada TROUBLESHOOTING poin 1.

### Jika sebelumnya pernah Build Failed
Setelah repo GitHub diperbaiki (Bagian 1), commit baru otomatis memicu
deploy ulang. Atau: **Vercel → project → Deployments → ⋯ pada deployment
teratas → Redeploy**.

---

## BAGIAN 5 — MASUK KE APLIKASI

Akun bawaan (kata sandi semua akun: **kredens123**):

| Email | Peran |
|-------|-------|
| asesi@kredens.go.id | Asesi (modul lengkap) |
| asesor@kredens.go.id | Asesor |
| asesor2@kredens.go.id | Asesor |
| asesor3@kredens.go.id | Asesor |
| asesor4@kredens.go.id | Asesor |
| operator@kredens.go.id | Operator Kredensial |
| ketuatim@kredens.go.id | Ketua Tim Kredensial |
| mitra@kredens.go.id | Mitra Bestari |
| pimpinan@kredens.go.id | Pimpinan Fasyankes |
| kadis@kredens.go.id | Kepala Dinas Kesehatan |
| superadmin@kredens.go.id | Superadmin (akses penuh seluruh modul) |

**Akses penuh Superadmin (fitur v1.0):**
- Akun superadmin dapat membuka **semua menu dan halaman** modul apa pun:
  kelola template kewenangan, verifikasi berkas & akun, kelola jadwal,
  penilaian kewenangan, rekomendasi tim, rekomendasi & ketetapan Kadis,
  hingga penerbitan Surat Penugasan Klinis (SPK).
- Menu sidebar superadmin dikelompokkan: *Verifikasi Operator* dan
  *Penilaian & Rekomendasi* — klik untuk membuka sub-menunya.
- Pada halaman Penilaian, superadmin melihat **seluruh pengajuan** tahap
  penilaian (tidak terbatas pada yang menetapkannya sebagai asesor).

**Pendaftaran akun mandiri (fitur v1.0):**
1. Halaman login → **Daftar di sini** → pilih peran **Asesi / Asesor / Pimpinan
   Fasyankes** (peran lain hanya dibuat oleh pengelola).
2. Akun baru berstatus *menunggu* dan belum bisa masuk.
3. Operator membuka menu **Verifikasi Akun** → klik **Verifikasi** → akun aktif.

**Template kewenangan klinis per profesi (fitur v1.0):**
- Daftar acuan **Dokter, Dokter Gigi, Perawat, Bidan** sudah terisi otomatis
  (berasal dari file Excel resmi).
- Asesi melihat daftar sesuai **Jenis Profesi** pada biodatanya (Riwayat Hidup),
  dan dapat memilih item dari daftar itu saat mengusulkan kewenangan.
- Untuk **profesi lain** (Apoteker, Nutritionis, dst.), Superadmin masuk lewat
  akun superadmin → menu **Template Kewenangan** → **Unggah Massal** file
  Excel/CSV berisi kolom Kode + Daftar Tindakan Klinis (+ Tingkatan, opsional).

**Alur penetapan 3 asesor:**
1. Operator membuka **Verifikasi Berkas** → pilih pengajuan berstatus
   *Diajukan/Verifikasi* → klik **"Lolos Verifikasi — Lanjut ke Penilaian Tim"**.
2. Muncul dialog pilihan asesor — **wajib memilih tepat 3 asesor**
   (tombol terkunci sampai terpilih 3/3).
3. Hanya 3 asesor tersebut yang melihat pengajuan di menu **Penilaian
   Kewenangan** dan dapat menyimpan penilaian; asesor lain tidak dapat mengaksesnya.
4. Selama tahap penilaian, operator dapat mengganti susunan tiga asesor
   melalui tombol **"Tetapkan / Ubah Tiga Asesor Penilai"**.

> Keamanan: setelah online, segera ganti kata sandi tiap akun lewat
> menu **Akun Saya → Keamanan**.

---

## TROUBLESHOOTING

**1. Vercel: Build Failed**
- Buka **Vercel → project → Deployments → klik deployment merah**
  → baca **Build Logs** → cari penanda `[KREDENS BUILD]`.
- Gagal di tahap mana?
  - **"PREFLIGHT GAGAL — FILE PROYEK DI GITHUB TIDAK LENGKAP"** → log
    **menyebut file/folder yang kurang**. Unggah bagian yang disebut
    (Add file → Upload files) → commit → Vercel otomatis deploy ulang.
  - **Gagal di TAHAP 1 (Prisma)** → jarang terjadi; umumnya gangguan jaringan
    saat mengunduh engine Prisma → cukup tekan **Redeploy**.
  - **Gagal di TAHAP 2 (Next Build)** → baca baris merah di atasnya:
    - `Module not found: ...` → file yang disebut belum terunggah ke GitHub.
      Unggah file/folder tersebut, commit.
    - `Failed to fetch ... Google Fonts` → `src/app/layout.tsx` versi LAMA
      masih ada di repo; unggah versi baru (tanpa `next/font/google`) —
      lihat TROUBLESHOOTING poin 5.
- Bila log **tidak menampilkan penanda `[KREDENS BUILD]` sama sekali**, berarti
  repo masih memakai konfigurasi lama → unggah `vercel.json` dan
  `scripts/vercel-build.mjs` versi baru (poin 5).
- Bila masih gagal: salin 10–20 baris terakhir yang merah dari Build Logs
  dan kirimkan kepada pengembang untuk dianalisis.

**2. Deploy sukses tapi halaman login tidak bisa masuk**
- Pastikan `NEXTAUTH_URL` sama persis dengan alamat situs Anda
  (tanpa garis miring di akhir) dan `NEXTAUTH_SECRET` sudah diisi.
- Pastikan Bagian 3 (isi tabel & akun) sudah dijalankan di Neon.

**3. Halaman error / "Table does not exist"**
- Tabel database belum dibuat → jalankan `init-neon.sql` dan `seed-akun.sql`
  di SQL Editor Neon (Bagian 3).

**4. Ingin memperbarui aplikasi nanti**
- Ubah file di GitHub (edit langsung di web, atau unggah ulang file yang
  berubah) → Vercel otomatis deploy ulang dalam ±1 menit.
- Jika skema database berubah (folder `prisma`), jalankan ulang langkah
  pembaruan tabel: `npx prisma db push --schema prisma/schema.postgres.prisma`.

**5. Memperbarui aplikasi yang SUDAH berjalan (ke versi terbaru)**
1. Ekstrak ZIP versi terbaru → salin/menimpa seluruh isinya ke folder repo lokal Anda.
2. Di folder repo: `git add .` → `git commit -m "Pembaruan KREDENS"` → `git push`.
3. Vercel otomatis men-deploy ulang (cek penanda `KREDENS BUILD` di Build Logs).
4. Jika ada perubahan database, jalankan file SQL patch yang disertakan
   (mis. `update-neon-v110.sql`) di SQL Editor Neon.
5. Pastikan halaman login menampilkan nomor versi yang benar di pojok bawah.

Bila log **tidak menampilkan penanda `[KREDENS BUILD]` sama sekali**, berarti
repo masih memakai konfigurasi lama → pastikan `vercel.json` dan
`scripts/vercel-build.mjs` versi baru sudah terunggah.
