-- =====================================================================
-- KREDENS Kukar — 010 STRUCTURED APPLICATION FORM
-- =====================================================================
-- Pengajuan kredensial berbasis PENGISIAN DATA TERSTRUKTUR — bukan
-- pengumpulan file dokumen. Satu-satunya file yang diunggah pemohon:
-- FOTO TERBARU FORMAL 4×6 CM (bucket profile-photos, sudah ada).
--
-- Prinsip:
--   • Tidak ada tabel/kolom lama yang dihapus — data historis dokumen
--     (applicant_documents) tetap utuh untuk pengajuan lama.
--   • Menambah kolom yang dibutuhkan formulir terstruktur.
--   • Tabel baru training_records (kompetensi & pelatihan, isian berulang).
--   • Snapshot formulir per pengajuan pada credentialing_applications.form_data
--     agar data yang diperiksa Operator identik dengan yang dikirim asesi.
--   • Akses asesor diperluas pada catatan pendidikan/pekerjaan (panel verifikasi).
--   Idempotent — aman dijalankan ulang. Tidak mengubah data apa pun.
-- =====================================================================

-- ---------------------------------------------------------------------
-- [F1] Kolom tambahan formulir terstruktur (non-destruktif)
-- ---------------------------------------------------------------------
-- Pendidikan: nomor & tanggal ijazah, IPK bila dipersyaratkan
alter table public.education_records
  add column if not exists diploma_number text,
  add column if not exists diploma_date date,
  add column if not exists gpa numeric(3,2);

-- Pengalaman kerja: nama fasilitas (bila belum terdaftar di tabel facilities) + unit kerja
alter table public.employment_records
  add column if not exists facility_name text,
  add column if not exists unit text;

-- Snapshot formulir (identitas, pendidikan, STR/SIP, pelatihan, pengalaman,
-- foto 4×6, pernyataan) — riwayat data yang diperiksa per pengajuan
alter table public.credentialing_applications
  add column if not exists form_data jsonb;

-- ---------------------------------------------------------------------
-- [F2] Tabel riwayat kompetensi & pelatihan (isian berulang)
-- ---------------------------------------------------------------------
create table if not exists public.training_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  application_id uuid references public.credentialing_applications(id) on delete set null,
  name text not null,
  training_type text,
  organizer text,
  certificate_number text,
  issue_date date,
  expiry_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_training_user on public.training_records(user_id, created_at desc);
create index if not exists idx_training_application on public.training_records(application_id);

drop trigger if exists trg_touch_training on public.training_records;
create trigger trg_touch_training before update on public.training_records
  for each row execute function public.touch_updated_at();

-- RLS tetap AKTIF: pemohon mengelola datanya sendiri; tim verifikasi membaca.
alter table public.training_records enable row level security;

drop policy if exists p_train_select on public.training_records;
create policy p_train_select on public.training_records for select to authenticated using (
  user_id = (select auth.uid())
  or (select public.is_superadmin())
  or (select public.has_role(auth.uid(), 'operator'))
  or (select public.has_role(auth.uid(), 'asesor'))
  or (select public.has_role(auth.uid(), 'kepala_puskesmas'))
);

drop policy if exists p_train_write on public.training_records;
create policy p_train_write on public.training_records for all to authenticated using (
  user_id = (select auth.uid()) or (select public.is_superadmin())
) with check (
  user_id = (select auth.uid()) or (select public.is_superadmin())
);

-- ---------------------------------------------------------------------
-- [F3] Panel verifikasi: asesor juga membaca pendidikan & pengalaman
--      (semantik lama diperluas — tidak ada yang dicabut)
-- ---------------------------------------------------------------------
drop policy if exists p_edu_select on public.education_records;
create policy p_edu_select on public.education_records for select to authenticated using (
  user_id = (select auth.uid())
  or (select public.is_superadmin())
  or (select public.has_role(auth.uid(), 'operator'))
  or (select public.has_role(auth.uid(), 'asesor'))
  or (select public.has_role(auth.uid(), 'kepala_puskesmas'))
);
drop policy if exists p_emp_select on public.employment_records;
create policy p_emp_select on public.employment_records for select to authenticated using (
  user_id = (select auth.uid())
  or (select public.is_superadmin())
  or (select public.has_role(auth.uid(), 'operator'))
  or (select public.has_role(auth.uid(), 'asesor'))
  or (select public.has_role(auth.uid(), 'kepala_puskesmas'))
);

-- ---------------------------------------------------------------------
-- [F4] GRANT standar (idempotent; selaras GRANT Supabase)
-- ---------------------------------------------------------------------
grant select, insert, update, delete on public.training_records to authenticated;
revoke all on public.training_records from anon;

-- ---------------------------------------------------------------------
-- [F5] Perbaikan policy update pengajuan: pemohon HARUS dapat mengirim.
--      Policy lama menolak status baru 'diajukan' pada WITH CHECK sehingga
--      tombol kirim pemohon tidak pernah lolos RLS (guard trigger
--      mengizinkan draft→diajukan & perlu_perbaikan→diajukan, policy tidak).
--      USING (baris lama): pemohon hanya menyentuh status
--        draft / perlu_perbaikan — TIDAK BERUBAH.
--      WITH CHECK (baris baru): tambah 'diajukan' (kirim / kirim ulang).
--      Transisi tetap divalidasi guard trigger; status lain (terverifikasi,
--      disetujui, dst.) tetap tidak dapat diatur pemohon.
-- ---------------------------------------------------------------------
drop policy if exists p_app_update on public.credentialing_applications;
create policy p_app_update on public.credentialing_applications for update to authenticated using (
  public.is_assigned_operator(id)
  or public.is_superadmin()
  or (applicant_id = (select auth.uid()) and status in ('draft','perlu_perbaikan'))
) with check (
  public.is_assigned_operator(id)
  or public.is_superadmin()
  or (applicant_id = (select auth.uid()) and status in ('draft','perlu_perbaikan','diajukan'))
);

analyze public.training_records;
analyze public.education_records;
analyze public.employment_records;
