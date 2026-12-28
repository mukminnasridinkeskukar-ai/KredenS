# Role dan Hak Akses — KREDENS Kukar

Akses ditegakkan di **tiga lapis**: (1) RLS Postgres di backend (lapis utama),
(2) guard halaman `DashboardShell` (route per role), (3) penyembunyian menu (kosmetik saja).

---

## 1. Superadmin

Dibuat melalui SQL/manual pertama kali. Akses administrasi penuh.

| Menu | Fungsi |
|---|---|
| Dashboard | Statistik global + grafik distribusi status/fasilitas/profesi |
| Manajemen Pengguna | Buat akun (Edge Function), reset password (password sementara), nonaktifkan/ban, hapus, ubah role, import CSV massal dengan laporan berhasil/gagal/duplikat |
| Fasilitas Kesehatan | CRUD + import/export CSV |
| Profesi | CRUD |
| Pengajuan Kredensial | Monitoring seluruh pengajuan; koreksi status (bypass guard, tercatat audit) |
| Penugasan Tim & Asesor | Kelola pembagian operator (3/pengajuan) & asesor seluruh pengajuan |
| Instrumen Penilaian | CRUD rubrik penilaian |
| Kewenangan Klinis | CRUD item induk kewenangan |
| Surat Penugasan Klinis | Terbitkan/cabut surat |
| Periode Kredensial | CRUD periode |
| Jadwal | CRUD jadwal (audiens publik/role) |
| Pengumuman | CRUD pengumuman |
| Regulasi | CRUD dasar hukum |
| Informasi PIC | Kelola kontak pengelola publik |
| Laporan | Laporan per fasilitas/profesi/status + export CSV |
| Audit Log | Lihat & export jejak aktivitas |
| Pengaturan Sistem | Jumlah operator, pejabat penetap, masa berlaku, pengingat |

**Batas keamanan:** Superadmin **tidak dapat melihat** password pengguna; reset hanya
menerbitkan password sementara sekali pakai. Tidak menyimpan plaintext.

## 2. Operator (Dinkes)

- Dashboard: statistik pengajuan yang ditangani.
- Pengajuan Kredensial: pemeriksaan administrasi; tindak lanjut status (verifikasi,
  pemeriksaan, perlu perbaikan + catatan, terverifikasi, tolak + alasan); verifikasi dokumen
  (terverifikasi / minta perbaikan); buat usulan kredensial; otorisasi koreksi penilaian.
- Penugasan: susun tim operator tepat **3 orang** (sistem menolak berlebih/duplikat) dan
  tugaskan asesor + batas waktu.
- Hasil Penilaian Asesor: pantau (read-only) — **tidak boleh mengubah hasil penilaian
  secara sepihak**; koreksi hanya via prosedur otorisasi ber-catatan.
- Jadwal, Laporan (filter + export CSV).

## 3. Kepala Puskesmas

- Hanya data fasilitasnya (RLS via `facility_users`).
- Dashboard unit: statistik tenaga, pengajuan, kewenangan, logbook.
- **Penetapan Kewenangan**: menetapkan kewenangan klinis atas rekomendasi Tim Ad hoc
  Kredensial — Permenkes 13/2025 Pasal 178 ayat (5). Bisa dialihkan ke Dinkes lewat
  Pengaturan Sistem.
- Tenaga Kesehatan Unit, Status Pengajuan, Kewenangan Klinis Unit, Surat Penugasan,
  Logbook Unit (+ verifikasi logbook), Jadwal, Laporan Unit (export CSV).

## 4. Asesor

- Hanya asesi yang ditugaskan (RLS + guard halaman).
- Form penilaian per instrumen: skor per item (maks per item), catatan ringkasan,
  rekomendasi; **simpan draft** / **kirim** (setelah dikirim terkunci).
- Prosedur koreksi: operator membuka status `dikoreksi` + catatan wajib → asesor
  merevisi dan mengirim ulang; seluruh perubahan tercatat.
- Rekomendasi kewenangan klinis (setuju / setuju dengan catatan / tidak setuju).
- Riwayat penilaian, jadwal.

## 5. Asesi (sidebar wajib sesuai spesifikasi)

| Menu | Isi |
|---|---|
| Dashboard | Status pengajuan, tahapan, jadwal, kekurangan dokumen, notifikasi, riwayat, ringkasan kewenangan |
| Profil | Nama, NIK, TTL, gender, alamat, telepon, email, pendidikan, profesi, fasilitas, kepegawaian, STR/SIP, foto profil, riwayat pendidikan & pekerjaan |
| Jadwal Kredensial | Jadwal pengajuan/pemeriksaan/penilaian/kredensialing/tahapan lanjutan |
| Pengajuan Kredensial | Buat pengajuan (kredensial awal/rekredensial/penambahan kewenangan), draft, kirim, unggah/ganti dokumen (versi), catatan perbaikan, riwayat |
| Kredensialing | Info proses, instrumen relevan, jadwal, status penilaian, catatan & hasil per tahap disahkan |
| Surat Penugasan | Surat penugasan klinis + cetak/simpan PDF |
| Rincian Kewenangan Klinis | Daftar kewenangan aktif, lingkup, status, masa berlaku, tanggal penetapan, riwayat |
| Logbook Kewenangan | Isi aktivitas per kewenangan aktif, tanggal, jumlah, keterangan, bukti, kirim verifikasi, status, riwayat verifikasi |

## Matriks Akses Singkat

| Aksi | SA | OP | KP | ASR | ASE |
|---|---|---|---|---|---|
| Kelola akun/role | ✅ | — | — | — | — |
| Buat pengajuan | — | — | — | — | ✅ |
| Verifikasi administrasi | ✅ | ✅ (tim) | — | — | — |
| Kelola tim operator & asesor | ✅ | ✅ | — | — | — |
| Penilaian | — | — | — | ✅ (ditugaskan) | — |
| Otorisasi koreksi penilaian | ✅ | ✅ (tim) | — | — | — |
| Rekomendasi | — | — | — | ✅ | — |
| Penetapan kewenangan klinis | ✅ | opsional (setting) | ✅ (bawaan, Ps.178(5)) | — | — |
| Terbitkan surat penugasan | ✅ | ✅ | — | — | — |
| Verifikasi logbook | ✅ | ✅ | ✅ (unit) | — | — |
| Isi logbook | — | — | — | — | ✅ |
| Lihat audit log | ✅ | — | — | — | — |
| Ubah konfigurasi sistem | ✅ | — | — | — | — |

---

## Penguatan RLS hasil audit (migration 003) — pengingat perbedaan dari rancangan awal

1. **Penyimpanan `documents`** — operator/asesor/kepala Puskesmas hanya dapat MEMBACA dokumen
   milik pengajuan yang berwenang (pemetaan `applicant_documents.file_path`), bukan seluruh bucket.
   Pemilik dokumen dan Superadmin tetap akses penuh.
2. **Logbook** — Kepala Puskesmas hanya melihat/memverifikasi logbook tenaga di fasilitasnya
   (`profiles.facility_id` ∈ fasilitas yang dipimpin). Pemilik logbook hanya dapat menyunting
   baris berstatus `draft`/`revisi` (dan mengirim → `dikirim`); logbook terverifikasi tidak
   dapat diubah sembarangan.
3. **Penugasan asesor** — asesor dapat menonaktifkan (menolak) penugasan miliknya sendiri,
   namun tidak dapat mengubah field lain atau menugaskan diri.
4. **Bucket `letters`** — hanya operator/superadmin yang dapat mengunggah.
5. **Pengumuman publik** — hanya tampil setelah `publish_at` terlewati (bukan sebelum jadwal).
6. **Pendaftaran mandiri** — selalu ber-role `asesi` (metadata role tidak dipercaya).
   Role staff hanya via Edge Function `admin-user-actions` (service_role) atau SQL Editor.
7. **Penetapan kewenangan klinis** — wajib melalui RPC `record_penetapan` (atomik, tervalidasi);
   guard mengizinkan pejabat penetap sesuai setting `penetapan_authority`.
