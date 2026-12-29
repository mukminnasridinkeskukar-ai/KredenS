# Database — KREDENS Kukar (Supabase PostgreSQL)

Seluruh skema didefinisikan pada `supabase/migrations/001_init_kredens_kukar.sql`
(idempotent untuk bagian seed; aman dijalankan ulang pada proyek kosong).

**Migration 003 (`003_security_hardening.sql`)** adalah lapisan pengamanan hasil audit —
**wajib dijalankan SETELAH 001** pada setiap lingkungan (produksi maupun dev), termasuk
database yang sudah berjalan. Isi ringkas:

| Kode | Perbaikan |
|---|---|
| S1 (KRITIS) | `handle_new_user` tidak lagi memercayai `role` dari metadata pendaftaran (client-controlled) — pendaftaran mandiri selalu ber-role `asesi`; role lain hanya ditetapkan Superadmin via Edge Function (service_role) atau SQL Editor. |
| S2 | Nomor keputusan SKK memakai sequence (anti tabrakan random()). |
| S3 | RLS logbook: pemilik hanya menyunting `draft`/`revisi`; kepala Puskesmas terbatas pada logbook unitnya. |
| S4 | Asesor dapat menonaktifkan (menolak) penugasan miliknya sendiri. |
| S5 | Storage `documents`: pembacaan operator/asesor/kepala dipersempit per pengajuan (dulu: seluruh bucket). |
| S6 | Bucket `letters` hanya operator/superadmin. |
| S7 (KRITIS) | Guard status mengizinkan konteks server tepercaya (`auth.uid()` null) dan pejabat penetap pada transisi `menunggu_persetujuan → disetujui` — tanpa ini penetapan kepala Puskesmas selalu gagal. |
| S8 | Superadmin dapat memperbarui pengajuan (fitur bypass status dashboard). |
| S9 | Pengumuman publik hanya tampil setelah `publish_at`. |
| S10 | RPC `record_penetapan` — penetapan atomik (keputusan + rincian + sinkronisasi status) dengan validasi wewenang, rekomendasi, dan anti-duplikat; + partial unique index `uq_decision_active_per_app`. |
| S11 | Kolom `appointment_letters.revocation_note` (alasan pencabutan tercatat). |
| S12 | Copy notifikasi surat diperbaiki. |

## 1. Ringkasan Tabel (31 tabel)

| Tabel | Fungsi | Relasi utama |
|---|---|---|
| `profiles` | Data diri tenaga (1:1 `auth.users`) | professions, facilities |
| `user_roles` | Role aktif pengguna (RBAC) | profiles |
| `facilities` | Puskesmas/fasilitas kesehatan | — |
| `facility_users` | Penautan user ↔ fasilitas (+ role_in_facility: kepala/operator/tenaga) | facilities, profiles |
| `professions` | Profesi tenaga medis & tenaga kesehatan | — |
| `education_records` | Riwayat pendidikan | profiles |
| `employment_records` | Riwayat pekerjaan/SK | profiles, facilities |
| `professional_licenses` | STR & SIP (jenis, nomor, masa berlaku) | profiles |
| `credentialing_periods` | Periode kredensial | — |
| `credentialing_applications` | Pengajuan kredensial/rekredensial (nomor otomatis KRD-YYYY-XXXXX) | profiles, professions, facilities, periods |
| `credentialing_proposals` | Usulan kredensial oleh operator | applications |
| `applicant_documents` | Dokumen asesi (versi, is_current, status verifikasi) | applications |
| `operator_assignments` | Tim operator per pengajuan (maks `operator_team_size`, bawaan 3) | applications, profiles |
| `assessor_assignments` | Penugasan asesor per pengajuan | applications, profiles |
| `assessment_instruments` | Instrumen penilaian (komponen JSONB) | professions |
| `assessor_evaluations` | Penilaian asesor (draft/dikirim/dikoreksi) | assignments, instruments |
| `assessment_details` | Skor per item instrumen | evaluations |
| `assessment_recommendations` | Rekomendasi kewenangan klinis (1 per pengajuan) | applications |
| `clinical_authority_items` | Induk kewenangan klinis per profesi | professions |
| `clinical_authority_decisions` | Penetapan/perubahan/pencabutan (nomor SKK, masa berlaku) | applications |
| `clinical_authority_details` | Rincian kewenangan per tenaga (status aktif/berakhir/dicabut) | decisions, items, profiles |
| `schedules` | Jadwal (audiens publik/role) | applications |
| `appointment_letters` | Surat penugasan klinis (nomor, penandatangan, masa berlaku) | profiles, applications, decisions |
| `logbooks` | Log aktivitas klinis per kewenangan | profiles, authority_details |
| `logbook_verifications` | Riwayat verifikasi logbook | logbooks |
| `notifications` | Notifikasi internal per pengguna | profiles |
| `announcements` | Pengumuman (publik/dashboard) | — |
| `regulations` | Regulasi terverifikasi + status + sumber resmi | — |
| `document_metadata` | Metadata dokumen umum | profiles |
| `audit_logs` | Jejak aktivitas (append-only, hanya superadmin bisa baca) | — |
| `system_settings` | Konfigurasi (JSONB): team size, authority penetap, validity, PIC, dll. | — |

## 2. Keamanan: Row Level Security

RLS **aktif pada seluruh tabel**. Fungsi bantu `SECURITY DEFINER` (dipanggil oleh kebijakan):

- `app_user_role(uid)`, `has_role(uid, role)`, `is_superadmin()`
- `user_facility_ids(uid)`, `is_facility_head_of(fid)`
- `can_view_application(app_id)` — superadmin ∨ pemohon ∨ operator tim ∨ asesor ∨ kepala fasilitas
- `is_assigned_operator(app)`, `is_assigned_assessor(app)`, `is_applicant(app)`
- `get_setting(key, default)`

Prinsip utama:

1. Asesi hanya dapat SELECT/UPDATE data miliknya (`user_id = auth.uid()`).
2. Asesor hanya dapat mengakses pengajuan yang ditugaskan.
3. Kepala Puskesmas hanya mengakses data fasilitasnya (via `facility_users`).
4. Operator mengakses pengajuan yang ditangani timnya.
5. Superadmin memiliki akses administrasi penuh.
6. `audit_logs`: SELECT hanya superadmin; INSERT hanya lewat trigger (definer) — pengguna biasa
   tidak dapat menulis/memanipulasi.
7. Landing publik hanya dapat membaca tabel non-sensitif: `announcements` (terbit),
   `schedules` (publik), `regulations`, `professions`, `facilities`, `system_settings`
   (kunci `pic_info`/`app_info`).

## 3. Trigger Penting

| Trigger | Perilaku |
|---|---|
| `on_auth_user_created` → `handle_new_user` | Otomatis membuat profiles + user_roles + STR awal + notifikasi sambutan |
| `trg_guard_app_status` → `guard_application_status` | Validasi transisi status per role; tolak transisi ilegal; stempel waktu tahapan; catatan perbaikan/penolakan wajib |
| `trg_guard_op_team` → `guard_operator_team_size` | Mencegah tim operator melebihi `operator_team_size` (bawaan 3) |
| `trg_guard_eval` → `guard_evaluation_edit` | Penilaian terkirim tidak dapat diubah langsung; koreksi hanya oleh operator berwenang (status dikoreksi + catatan wajib) |
| `trg_sync_decision` | Penetapan kewenangan klinis → status pengajuan menjadi `disetujui` |
| `trg_sync_letter` | Surat penugasan diterbitkan → status menjadi `selesai` |
| `trg_audit_*` (21 tabel) | Audit trail insert/update/delete + diff JSONB |
| `trg_notify_*` | Notifikasi otomatis: perubahan status, penugasan, penilaian terkirim, rekomendasi, penetapan, surat, logbook, dokumen, jadwal |
| `trg_touch_*` | `updated_at` otomatis |

## 4. Storage (bucket privat)

| Bucket | Isi | Batas | Kebijakan |
|---|---|---|---|
| `documents` | Dokumen pengajuan (`{userId}/application_{id}/…`), bukti logbook | 10 MB | owner + superadmin + operator + asesor + kepala fasilitas (baca); tulis hanya ke folder sendiri |
| `profile-photos` | Foto profil (`{userId}/…`) | 2 MB | owner + role terkait |
| `letters` | Berkas surat (opsional) | 10 MB | owner + superadmin/operator |

Pembacaan dokumen privat menggunakan **signed URL** berumur pendek (5 menit).

## 5. Seed Data Referensi

- 22 profesi ber-STR/SIP (5 Tenaga Medis: Dokter, Dokter Gigi, Dokter & Dokter Gigi Spesialis, Apoteker;
  17 Tenaga Kesehatan: Perawat, Bidan, Ahli Gizi, ATLM, ATR, TKK 4 segi, Fisioterapis, Okupasi Terapis,
  Terapis Wicara, Refraksionis Optisi, Perekam Medis, Tenaga Teknis Kefarmasian) — migration 004a.
- 32 Puskesmas Kabupaten Kutai Kartanegara (nama sesuai menu Puskesmas dinkes.kukarkab.go.id;
  5 baris kecamatan masih inferensi) + pilihan non-Puskesmas: Dinas Kesehatan, klinik, apotek,
  tempat praktik mandiri, balai kesehatan (migration 004a/004b). Unit konkret ditambah Superadmin.
- 1 periode aktif.
- 4 regulasi terverifikasi (UU 17/2023, PP 28/2024, Permenkes 19/2024, Permenkes 13/2025)
  dengan kutipan pasal resmi.
- 2 instrumen penilaian (kredensial & rekredensial) berbasis Pasal 180 ayat (5)-(6).
- 12 contoh item kewenangan klinis (dokter, dokter gigi, perawat, bidan, gizi, farmasi,
  sanitarian, lab medik) — dapat disesuaikan kebijakan.
- Pengaturan sistem: `operator_team_size=3`, `penetapan_authority=kepala_puskesmas`,
  `authority_validity_years=5`, `rekredensial_reminder_months=6`, `letter_issued_days=5`,
  `pic_info`, `app_info`.

## 6. Migrasi & Versioning

- `001_init_kredens_kukar.sql` — skema + keamanan + seed (satu file lengkap, dapat di-paste
  ke SQL Editor atau `supabase db push`).
- `002_demo_data_optional.sql` — data demo (opsional, bukan produksi).
- `004a_register_profesi_puskesmas.sql` — profesi lengkap, 32 Puskesmas, trigger registrasi (STR+SIP), NIK unik, RPC `check_registration_available`.
- `004b_fasilitas_non_puskesmas.sql` — nilai enum jenis fasilitas + seed non-Puskesmas (jalankan setelah 004a commit).
- `../buat_superadmin.sql` — membuat akun Superadmin langsung via SQL Editor.
- Setiap perubahan skema lanjutan: buat file baru bernomor berikutnya, jangan ubah file lama
  yang sudah diterapkan.
