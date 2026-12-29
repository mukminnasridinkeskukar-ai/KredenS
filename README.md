# KREDENS Kukar

**Kredensial Tenaga Medis dan Tenaga Kesehatan Kabupaten Kutai Kartanegara**
Dinas Kesehatan Kabupaten Kutai Kartanegara

Platform digital untuk pengajuan, pemeriksaan, penilaian, penetapan, pemantauan, dan evaluasi
kewenangan klinis Tenaga Medis dan Tenaga Kesehatan di lingkungan Puskesmas Kabupaten
Kutai Kartanegara.

---

## Arsitektur (WAJIB — tidak boleh diubah)

| Lapisan | Teknologi |
|---|---|
| Repository frontend | **GitHub** (satu-satunya) |
| Hosting frontend | **Cloudflare Pages** (satu-satunya, static export) |
| Backend | **Supabase** — PostgreSQL, Auth, Storage, Edge Functions |
| Framework | Next.js 16 (App Router, TypeScript, Tailwind CSS v4) — build static export |

**Larangan:** Vercel, Netlify, Firebase, Neon, Railway, Render, backend pihak ketiga lain,
localStorage sebagai penyimpanan data. Data aplikasi hanya disimpan di Supabase;
localStorage hanya dipakai oleh standar PWA/supabase-js untuk sesi login (bukan data aplikasi).

## Struktur Proyek

```
kredens-kukar/
├── src/
│   ├── app/                     # Halaman (App Router)
│   │   ├── page.tsx             # Landing publik + splash 3 detik
│   │   ├── login/ register/ pic/
│   │   └── (app)/               # Area terautentikasi (shell dashboard)
│   │       ├── superadmin/      # 17 menu Superadmin
│   │       ├── operator/        # 6 menu Operator
│   │       ├── kepala-puskesmas/# 9 menu Kepala Puskesmas
│   │       ├── asesor/          # 4 menu Asesor
│   │       ├── asesi/           # 8 menu Asesi (sesuai spesifikasi)
│   │       ├── notifikasi/ profil/
│   ├── components/              # UI, DataTable, SimpleCrud, FileUpload, shell, dll.
│   ├── lib/                     # Supabase client, auth, konstanta, query, tipe
├── public/                      # Logo, ikon PWA, manifest, service worker, offline.html
├── supabase/
│   ├── migrations/001_init_kredens_kukar.sql   # Skema + RLS + trigger + seed
│   ├── migrations/002_demo_data_optional.sql   # Data demo (opsional)
│   ├── migrations/003_security_hardening.sql   # WAJIB — penguatan keamanan hasil audit
│   ├── migrations/004a_register_profesi_puskesmas.sql  # 22 profesi ber-SIP + 32 Puskesmas + trigger registrasi
│   ├── migrations/004b_fasilitas_non_puskesmas.sql      # klinik/apotek/praktik mandiri/balai kesehatan
│   ├── buat_superadmin.sql  # Buat Superadmin langsung via SQL Editor
│   └── functions/admin-user-actions/           # Edge Function (create/reset/ban/delete)
├── docs/                        # Dokumentasi lengkap
└── PANDUAN_DEPLOYMENT.md        # Deployment GitHub + Cloudflare Pages + Supabase
```

## Menjalankan Lokal

```bash
cp .env.example .env.local    # isi NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_ANON_KEY
npm install
npm run dev                   # http://localhost:3000
npm run build                 # hasil static export di folder out/
```

**Setup database proyek Supabase baru:** paste sekali `supabase/INSTALL_LENGKAP.sql`
ke SQL Editor (skema + RLS + trigger + storage + seed + penguatan keamanan dalam satu file).

## Akun & Login

- Login menggunakan **username + password** (bukan email). Username dipetakan secara
  deterministik ke email autentikasi internal `username@users.kredenskukar.id`.
- Password tidak pernah disimpan plaintext; Superadmin hanya dapat menerbitkan
  **password sementara** melalui Edge Function.
- Akun Superadmin pertama dibuat langsung via SQL: `supabase/buat_superadmin.sql` (SQL Editor).
- Formulir registrasi: profesi ber-STR/SIP (Tenaga Medis/Tenaga Kesehatan), Puskesmas (32 di Kukar)
  atau fasilitas lain (RS, klinik, apotek, praktik mandiri, balai kesehatan, Dinkes), NIK unik, STR + SIP.
- 5 role: `superadmin`, `operator`, `kepala_puskesmas`, `asesor`, `asesi` — masing-masing
  memiliki sidebar, dashboard, dan hak akses (RLS) berbeda.

## Alur Proses (ringkas)

1. Asesi registrasi → lengkapi profil → buat pengajuan → unggah dokumen → kirim.
2. Operator memeriksa administrasi, memverifikasi dokumen, meminta perbaikan bila perlu.
3. Satu asesi ditangani **tepat 3 Operator** (konfigurable di Pengaturan).
4. Operator menugaskan **Asesor**; asesor menilai dengan instrumen berbasis
   Permenkes 13/2025 Pasal 180 ayat (5)-(6), menyimpan draft / mengirim hasil.
5. Rekomendasi kewenangan klinis disahkan → **pimpinan Puskesmas menetapkan kewenangan
   klinis** (Permenkes 13/2025 Ps.178 ayat 5).
6. **Surat penugasan klinis** diterbitkan (≤ 5 hari kerja, Ps.180 ayat 8), masa berlaku
   **5 tahun** (Ps.180 ayat 1).
7. Asesi mengisi **logbook**, dijalankan pemantauan, dan **rekredensial** diingatkan otomatis.

Transisi status divalidasi oleh trigger database (`guard_application_status`) — transisi
tidak sah ditolak backend, dan seluruh perubahan masuk **audit log**.

## Dokumentasi

- [PANDUAN_DEPLOYMENT.md](PANDUAN_DEPLOYMENT.md) — Supabase, GitHub, Cloudflare Pages, env vars
- [docs/DATABASE.md](docs/DATABASE.md) — skema, relasi, RLS, trigger
- [docs/ROLE_DAN_HAK_AKSES.md](docs/ROLE_DAN_HAK_AKSES.md) — RBAC per role
- [docs/REGULASI.md](docs/REGULASI.md) — dasar hukum terverifikasi
- [docs/LAPORAN_PENGUJIAN.md](docs/LAPORAN_PENGUJIAN.md) — hasil pengujian & pemecahan masalah
- [docs/PWA.md](docs/PWA.md) — instalasi aplikasi & perilaku offline

## Keamanan

- Row Level Security aktif pada seluruh tabel berbasis data pengguna.
- RBAC: asesi → data miliknya; asesor → asesi yang ditugaskan; kepala puskesmas → fasilitasnya;
  operator → pengajuan yang ditugaskan; superadmin → administrasi penuh.
- **Pendaftaran mandiri selalu ber-role `asesi`** — role staff hanya ditetapkan Superadmin
  (perbaikan eskalasi privilege, migration 003).
- Bucket Storage privat (documents, profile-photos, letters) + kebijakan akses per role —
  pembacaan dokumen staf dipersempit per pengajuan (migration 003).
- `service_role` key hanya ada di Edge Function — **tidak pernah** di frontend.
- Audit log untuk login, perubahan data, penugasan, penilaian, penetapan, surat, logbook,
  reset password, dan konfigurasi.
- Penetapan kewenangan klinis atomik via RPC `record_penetapan` (validasi wewenang,
  rekomendasi, anti-duplikat).
