# PWA — KREDENS Kukar

## 1. Manifest

`public/manifest.webmanifest` — nama **KREDENS Kukar**, short name **KREDENS**,
`display: standalone`, tema `#0B3B5C`, ikon 192/512 + maskable 512, `start_url: /`.

## 2. Service Worker (`public/sw.js`)

| Sumber | Strategi |
|---|---|
| Shell (/, offline.html, manifest, logo, ikon) | Precache saat install |
| Aset statis (`/_next/static`, ikon, font) | Cache-first |
| Navigasi halaman | Network-first → fallback `offline.html` |
| API Supabase (rest/auth/storage/functions) | **Selalu network — tidak pernah di-cache** |

- Versi cache `kredens-vX.Y.Z`; aktivasi menghapus cache lama (auto-update).
- Update manual: aplikasi kirim pesan `SKIP_WAITING`.

## 3. Instalasi per Platform

| Platform | Cara | Tombol |
|---|---|---|
| Android + Chrome/Edge | Banner/tombol instalasi (`beforeinstallprompt`) | **Install KREDENS** (landing + header) |
| Windows/macOS + Chrome/Edge | Ikon instal di address bar / Menu → Install | **Install KREDENS** |
| iPhone/iPad (Safari) | Share → Add to Home Screen (panduan modal lengkap) | Tombol membuka panduan |
| Firefox/Safari desktop | Menu "Install Application"/"Add to Dock" | Panduan tersedia |

Tombol **hanya tampil** bila mekanisme instalasi tersedia; setelah terinstal berubah menjadi
label "Aplikasi terinstal".

## 4. Perilaku Offline

- Halaman tersimpan menampilkan konten shell; permintaan data gagal → `offline.html` +
  indikator kuning di atas aplikasi.
- **Tidak ada tulis data offline**: form mengandalkan jaringan; konfirmasi "tersimpan"
  hanya muncul setelah Supabase mengonfirmasi (query sukses). Upload gagal → pesan error,
  tidak ada klaim keberhasilan palsu.
- Setelah koneksi kembali, muat ulang halaman mengambil data terbaru.

## 5. Splash & Identitas

- Splash aplikasi web: logo saja, tepat **3 detik**, sekali per sesi.
- Splash PWA bawaan OS memakai `background_color` + ikon manifest.
- Ikon dibuat dari logo resmi KREDENS (`public/logo.svg`) — file logo mudah diganti tanpa
  mengubah kode (regenerasi ikon ulang).
