# KREDENS

**Tata Kelola Kredensial Tenaga Medis dan Tenaga Kesehatan Kabupaten Kutai Kartanegara**

Platform satu pintu untuk mengelola proses kredensialing tenaga medis dan tenaga kesehatan di lingkungan Dinas Kesehatan Kabupaten Kutai Kartanegara — mulai dari pengajuan, biodata dan formulir, penilaian tim kredensial, rekomendasi Kepala Dinas Kesehatan, hingga Surat Penugasan Klinis (SPK) dan Rincian Kewenangan Klinis (RKK).

---

## Fitur

### Multi-role (7 jenis akun)
| Akun | Status Modul |
|------|--------------|
| **Asesi** (tenaga medis/kesehatan pengusul) | Lengkap — siap dipakai |
| Asesor | Placeholder — dikembangkan pada fase berikutnya |
| Operator Kredensial | Placeholder — dikembangkan pada fase berikutnya |
| Ketua Tim Kredensial | Placeholder — dikembangkan pada fase berikutnya |
| Mitra Bestari | Placeholder — dikembangkan pada fase berikutnya |
| Pimpinan Fasyankes | Placeholder — dikembangkan pada fase berikutnya |
| Kepala Dinas Kesehatan | Placeholder — dikembangkan pada fase berikutnya |

### Modul Akun Asesi
- **Dashboard** — ringkasan status pengajuan, kelengkapan biodata, dan jadwal terdekat.
- **Pengajuan** — buat pengajuan *Kredensial* / *Rekredensial*, ajukan, pantau alur 8 tahap (Draf → Diajukan → Verifikasi Operator → Penilaian Tim → Rekomendasi Tim → Ketetapan Kadis → Surat Penugasan → Selesai).
- **Biodata** (dapat disunting seluruhnya):
  - *Riwayat Hidup* — data pribadi, riwayat pendidikan, pengalaman kerja, pengembangan kompetensi 5 tahun terakhir (mengikuti sheet `RIWAYAT HIDUP` pada template Excel).
  - *Formulir* — pernyataan kompetensi, sertifikasi (Perguruan Tinggi, Kolegium, Uji Kompetensi), STR, SIP, dan surat permohonan kredensial (mengikuti sheet `FORMULIR`).
  - *Rincian Kewenangan Klinis* — daftar diagnosa/keterampilan yang diusulkan dengan kode diminta 1–4 sesuai legenda (mengikuti sheet `RINCIAN KEWENANGAN KLINIS`).
- **Kredensialing** (hanya-lihat / read-only):
  - *Rekomendasi Tim* — kesimpulan penilaian tim kredensial + rincian kode rekomendasi.
  - *Rekomendasi Kadis* — surat rekomendasi penetapan kewenangan klinis.
  - *Lampiran Rekomendasi Kadis* — daftar ketetapan kewenangan klinis.
- **SPK dan RKK** (read-only):
  - *Surat Penugasan Klinis* — SPK yang diterbitkan Kepala UPTD.
  - *Rincian Kewenangan Klinis* — RKK final (kewenangan disetujui penuh / dengan supervisi).
- **Jadwal Kredensial** — agenda telaah berkas, asesmen, penilaian lapangan, dst.
- **Akun Saya** (menu terpisah di bagian bawah sidebar) — profil dan keamanan (ganti kata sandi, keluar).

## Tumpuan Teknologi
- **Next.js 16** (App Router) + **TypeScript**
- **Tailwind CSS 4** + shadcn/ui
- **Prisma ORM** — SQLite untuk pratinjau lokal, **PostgreSQL (Neon)** untuk produksi
- **NextAuth v4** (credentials, JWT session) — aman untuk serverless Vercel
- Deployment target: **GitHub → Vercel**, database **Neon**

---

## Menjalankan Secara Lokal

```bash
# 1. Install dependensi
bun install        # atau: npm install

# 2. Salin environment
cp .env.example .env
# sesuaikan DATABASE_URL lokal: file:./db/custom.db

# 3. Dorong skema ke database + isi data demo
bun run db:push
bun run seed

# 4. Jalankan
bun run dev
```

### Akun Demo (data seed)
| Email | Peran |
|-------|-------|
| asesi@kredens.go.id | Asesi |
| asesor@kredens.go.id | Asesor |
| operator@kredens.go.id | Operator Kredensial |
| ketuatim@kredens.go.id | Ketua Tim Kredensial |
| mitra@kredens.go.id | Mitra Bestari |
| pimpinan@kredens.go.id | Pimpinan Fasyankes |
| kadis@kredens.go.id | Kepala Dinas Kesehatan |

Kata sandi seluruh akun demo: **kredens123**

---

## Deployment: GitHub + Vercel + Neon

### 1. Siapkan Database Neon
1. Daftar/masuk ke [neon.tech](https://neon.tech) → **Create Project** (pilih region terdekat, mis. Singapore).
2. Buka **Dashboard → Connection Details**, salin *connection string* berformat:
   `postgresql://USER:PASSWORD@EP-HOST/DBNAME?sslmode=require`
3. Dorong skema Prisma (varian PostgreSQL) ke Neon dari komputer Anda:
   ```bash
   # gunakan schema.postgres.prisma dengan DATABASE_URL dari Neon
   DATABASE_URL="postgresql://..." bun run db:push:pg
   # (opsional) isi data demo awal:
   DATABASE_URL="postgresql://..." bun run seed
   ```
   > Catatan: `scripts/seed.ts` cocok untuk kedua provider (SQLite/PostgreSQL).
   > Alternatif tanpa bun: `npx tsx scripts/seed.ts`.

### 2. Push Proyek ke GitHub
```bash
git init
git add .
git commit -m "KREDENS: platform kredensial tenaga medis & kesehatan Kukar"
git branch -M main
git remote add origin https://github.com/<username>/kredens.git
git push -u origin main
```

### 3. Import ke Vercel
1. Masuk [vercel.com](https://vercel.com) → **Add New → Project** → pilih repositori GitHub Anda.
2. Framework preset terdeteksi otomatis (**Next.js**). Biarkan pengaturan build default.
3. Buka **Environment Variables**, tambahkan:
   | Key | Value |
   |-----|-------|
   | `DATABASE_URL` | connection string Neon (`postgresql://...sslmode=require`) |
   | `NEXTAUTH_SECRET` | string acak 32+ karakter (`openssl rand -hex 32`) |
   | `NEXTAUTH_URL` | `https://<nama-project>.vercel.app` |
4. **Deploy**.

### 4. Selesai
Aplikasi aktif di `https://<nama-project>.vercel.app`. Setiap `git push` ke `main` akan memicu deploy ulang otomatis.

### Cara kerja pemilihan skema Prisma (otomatis)
Proyek memuat dua skema Prisma: `prisma/schema.prisma` (SQLite, pratinjau lokal) dan `prisma/schema.postgres.prisma` (PostgreSQL/Neon, produksi). Hook `postinstall` (`scripts/prisma-generate.mjs`) memeriksa `DATABASE_URL` pada fase build:
- `DATABASE_URL` berawalan `postgresql://` → Prisma Client dibuat dari `schema.postgres.prisma`
- selain itu → Prisma Client dibuat dari `schema.prisma` (SQLite)

Dengan begitu build Vercel **selalu** menghasilkan client yang cocok dengan database produksi tanpa konfigurasi tambahan. Bila ingin memaksa manual, atur Build Command di Vercel:

```bash
npx prisma generate --schema prisma/schema.postgres.prisma && next build
```

> **Penting Vercel + Neon:** NextAuth berjalan dengan strategi **JWT** sehingga tidak memerlukan tabel sesi; Prisma Client berjalan normal di runtime Node.js Vercel. Untuk koneksi lebih efisien pada skala besar, pertimbangkan *pooled connection string* Neon (`...-pooler...`) pada `DATABASE_URL`.

---

## Struktur Proyek (Inti)

```
prisma/
  schema.prisma                # skema SQLite (pratinjau lokal)
  schema.postgres.prisma       # skema PostgreSQL (Neon produksi)
scripts/
  seed.ts                      # data demo 7 akun + contoh pengajuan
src/
  app/
    login/                     # halaman masuk
    (app)/                     # area terproteksi (sidebar + header)
      dashboard/               # dashboard per peran
      pengajuan/               # daftar + buat + detail pengajuan
      biodata/                 # riwayat-hidup, formulir, kewenangan-klinis
      kredensialing/           # rekomendasi tim, kadis, lampiran (read-only)
      spk-rkk/                 # surat penugasan klinis, RKK final (read-only)
      jadwal-kredensial/       # agenda kredensialing
      akun-saya/               # profil & keamanan
    api/                       # REST API (auth, biodata, pengajuan, jadwal, akun)
  components/kredens/          # AppShell, dashboard, badge, komponen read-only
  lib/                         # auth, db, constants, password, format
```

## Alur Pengembangan Berikutnya ( fase 2+)
- Modul Operator Kredensial: verifikasi berkas, penjadwalan, penerbitan dokumen.
- Modul Asesor & Mitra Bestari: pengisian kode rekomendasi per kewenangan.
- Modul Ketua Tim: simpulan rekomendasi & penetapan.
- Modul Pimpinan Fasyankes: penerbitan SPK.
- Modul Kepala Dinas: surat rekomendasi & ketetapan.
- Unduh PDF per lembar dokumen (mengikuti format template Excel).
