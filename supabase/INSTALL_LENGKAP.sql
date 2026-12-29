-- ============================================================================
-- ██╗██╗  ██╗██████╗ ███████╗██████╗ ███████╗███╗   ██╗███████╗
-- ██║██║ ██╔╝██╔══██╗██╔════╝██╔══██╗██╔════╝████╗  ██║██╔════╝
-- ██║█████╔╝ ██████╔╝█████╗  ██████╔╝█████╗  ██╔██╗ ██║█████╗
-- ██║██╔═██╗ ██╔══██╗██╔══╝  ██╔══██╗██╔══╝  ██║╚██╗██║██╔══╝
-- ██║██║  ██╗██║  ██║███████╗██║  ██║███████╗██║ ╚████║███████╗
-- ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚══════╝╚═╝  ╚═══╝╚══════╝
-- KREDENS KUKAR — Kredensial Tenaga Medis & Tenaga Kesehatan
-- Kabupaten Kutai Kartanegara — Dinas Kesehatan
-- ============================================================================
-- ⬇⬇⬇  FILE INSTALASI DATABASE LENGKAP (SATU KALI JALAN)  ⬇⬇⬇
--
-- Untuk: PROYEK SUPABASE BARU / KOSONG.
-- Isi   : Skema penuh (31 tabel) + RLS + trigger + bucket storage + seed data
--         + PENGAMANAN HASIL AUDIT (migration 003 sudah terintegrasi di bawah)
--         + MIGRATION 004a/004b (22 profesi ber-STR/SIP, 32 Puskesmas Kukar, jenis
--           fasilitas non-Puskesmas, trigger registrasi STR+SIP, NIK unik).
--
-- Cara pakai:
--   1) Supabase Dashboard → SQL Editor → New query
--   2) Paste SELURUH isi file ini → Run (± 10-20 detik)
--   3) Selesai. Lanjut ke checklist pascainstall di PANDUAN_DEPLOYMENT.md:
--      - Authentication → Providers → Email → NONAKTIFKAN "Confirm email"
--      - Deploy Edge Function: supabase functions deploy admin-user-actions
--      - Registrasi akun pertama → angkat role-nya menjadi superadmin via SQL
--   Opsional (khusus pengujian): jalankan migrations/002_demo_data_optional.sql
--
-- Struktur file:
--   BAGIAN A — Migration 001: struktur, RLS awal, trigger, seed
--   BAGIAN B — Migration 003: penguatan keamanan hasil audit
--              (mendefinisikan ulang fungsi/policy yang diperbaiki —
--               definisi terakhir yang berlaku; aman dijalankan ulang)
-- ============================================================================
-- ============================================================================
-- KREDENS KUKAR — Kredensial Tenaga Medis dan Tenaga Kesehatan
-- Kabupaten Kutai Kartanegara
-- Migration 001: Struktur database, keamanan (RLS), trigger, dan seed data
-- ----------------------------------------------------------------------------
-- Cara pakai:
--   1) supabase db push          (jika menggunakan Supabase CLI), ATAU
--   2) Tempel seluruh isi file ini ke Supabase Dashboard -> SQL Editor -> Run
-- Jalankan berurutan; file ini idempotent untuk bagian seed (ON CONFLICT).
-- ============================================================================

-- ============================================================================
-- BAGIAN 1 — EXTENSIONS & ENUM
-- ============================================================================
create extension if not exists pgcrypto;

do $$ begin
  create type public.user_role_enum as enum ('superadmin','operator','kepala_puskesmas','asesor','asesi');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.application_type_enum as enum ('kredensial_awal','rekredensial','penambahan_kewenangan');
exception when duplicate_object then null; end $$;

-- Status sesuai ketentuan alur proses (bagian 7 spesifikasi)
do $$ begin
  create type public.application_status_enum as enum (
    'draft','diajukan','menunggu_verifikasi','dalam_pemeriksaan','perlu_perbaikan',
    'terverifikasi','menunggu_penilaian','dalam_penilaian','menunggu_rekomendasi',
    'menunggu_persetujuan','disetujui','ditolak','selesai','rekredensial');
exception when duplicate_object then null; end $$;

do $$ begin create type public.doc_status_enum as enum ('menunggu','terverifikasi','perlu_perbaikan','ditolak');
exception when duplicate_object then null; end $$;

do $$ begin create type public.evaluation_status_enum as enum ('draft','dikirim','dikoreksi');
exception when duplicate_object then null; end $$;

do $$ begin create type public.recommendation_enum as enum ('setuju','setuju_dengan_catatan','tidak_setuju');
exception when duplicate_object then null; end $$;

do $$ begin create type public.logbook_status_enum as enum ('draft','dikirim','terverifikasi','revisi','ditolak');
exception when duplicate_object then null; end $$;

do $$ begin create type public.gender_enum as enum ('L','P');
exception when duplicate_object then null; end $$;

do $$ begin create type public.facility_type_enum as enum ('puskesmas','rumah_sakit','klinik','apotek','praktik_mandiri','balai_kesehatan','dinas_kesehatan','lainnya');
exception when duplicate_object then null; end $$;

do $$ begin create type public.schedule_type_enum as enum ('pengajuan','pemeriksaan_administrasi','penilaian','kredensialing','lainnya');
exception when duplicate_object then null; end $$;

do $$ begin create type public.regulation_category_enum as enum ('undang_undang','peraturan_pemerintah','permenkes','kmk','lainnya');
exception when duplicate_object then null; end $$;

do $$ begin create type public.regulation_status_enum as enum ('berlaku','dicabut_sebagian','tidak_berlaku','perlu_verifikasi');
exception when duplicate_object then null; end $$;

do $$ begin create type public.decision_type_enum as enum ('penetapan','perubahan','pencabutan');
exception when duplicate_object then null; end $$;

do $$ begin create type public.decision_status_enum as enum ('diterbitkan','dicabut','berakhir');
exception when duplicate_object then null; end $$;

do $$ begin create type public.license_type_enum as enum ('str','sip');
exception when duplicate_object then null; end $$;

create sequence if not exists application_number_seq start 1;

-- ============================================================================
-- Postgres memvalidasi body LANGUAGE SQL saat CREATE FUNCTION (mengharuskan
-- tabel yang dirujuk sudah ada). Karena itu urutan file dianyak:
-- TABEL (BAGIAN 2) dibuat sebelum FUNGSI BANTU (BAGIAN 3). Pengaman tambahan:
set check_function_bodies = off;

-- BAGIAN 2 — TABEL UTAMA (dibuat sebelum fungsi bantu)
-- ============================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  full_name text not null,
  nik varchar(16),
  place_of_birth text,
  date_of_birth date,
  gender public.gender_enum,
  address text,
  phone text,
  email text,
  photo_url text,
  profession_id uuid,
  facility_id uuid,
  education_level text,
  employment_status text,
  status text not null default 'aktif' check (status in ('aktif','nonaktif','ditangguhkan')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.user_role_enum not null,
  is_active boolean not null default true,
  assigned_by uuid,
  created_at timestamptz not null default now(),
  -- ditambahkan oleh migration 005 (kini terintegrasi) — dipakai trigger touch_updated_at
  updated_at timestamptz not null default now(),
  unique (user_id, role)
);

create table if not exists public.facilities (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  type public.facility_type_enum not null default 'puskesmas',
  sub_district text,
  address text,
  phone text,
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.facility_users (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_in_facility text not null default 'tenaga' check (role_in_facility in ('kepala','operator','tenaga')),
  is_primary boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (facility_id, user_id)
);

create table if not exists public.professions (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  category text not null check (category in ('tenaga_medis','tenaga_kesehatan')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.education_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  degree text not null,
  institution text not null,
  major text,
  start_year int,
  end_year int,
  certificate_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.employment_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  facility_id uuid references public.facilities(id) on delete set null,
  position text,
  employment_status text,
  start_date date,
  end_date date,
  sk_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.professional_licenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  license_type public.license_type_enum not null,
  license_number text not null,
  profession_id uuid references public.professions(id) on delete set null,
  issue_date date,
  expiry_date date,
  issuing_authority text,
  file_url text,
  verification_status text not null default 'menunggu' check (verification_status in ('menunggu','terverifikasi','perlu_perbaikan','ditolak')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, license_type, license_number)
);

create table if not exists public.credentialing_periods (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  start_date date,
  end_date date,
  status text not null default 'aktif' check (status in ('aktif','tidak_aktif','selesai')),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.credentialing_applications (
  id uuid primary key default gen_random_uuid(),
  application_number text unique,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  period_id uuid references public.credentialing_periods(id) on delete set null,
  type public.application_type_enum not null default 'kredensial_awal',
  status public.application_status_enum not null default 'draft',
  profession_id uuid references public.professions(id) on delete set null,
  facility_id uuid references public.facilities(id) on delete set null,
  current_stage text,
  motivation text,
  notes text,
  revision_request text,
  rejection_reason text,
  submitted_at timestamptz,
  verified_at timestamptz,
  assessed_at timestamptz,
  decided_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_applications_applicant on public.credentialing_applications(applicant_id);
create index if not exists idx_applications_status on public.credentialing_applications(status);
create index if not exists idx_applications_facility on public.credentialing_applications(facility_id);
create index if not exists idx_applications_period on public.credentialing_applications(period_id);

create table if not exists public.credentialing_proposals (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.credentialing_applications(id) on delete cascade,
  proposal_number text,
  summary text,
  proposed_authorities jsonb,
  status text not null default 'draft' check (status in ('draft','diajukan','diproses','disetujui','ditolak')),
  proposed_by uuid,
  proposed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.applicant_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.credentialing_applications(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_type text not null,
  title text not null,
  file_path text not null,
  file_name text,
  mime_type text,
  file_size bigint,
  version int not null default 1,
  is_current boolean not null default true,
  status public.doc_status_enum not null default 'menunggu',
  verification_note text,
  verified_by uuid,
  verified_at timestamptz,
  uploaded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_documents_application on public.applicant_documents(application_id);
create index if not exists idx_documents_user on public.applicant_documents(user_id);

create table if not exists public.operator_assignments (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.credentialing_applications(id) on delete cascade,
  operator_id uuid not null references public.profiles(id) on delete cascade,
  role_in_team text not null default 'anggota' check (role_in_team in ('ketua','anggota')),
  is_active boolean not null default true,
  assigned_by uuid,
  assigned_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (application_id, operator_id)
);

create table if not exists public.assessor_assignments (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.credentialing_applications(id) on delete cascade,
  assessor_id uuid not null references public.profiles(id) on delete cascade,
  scope text,
  due_date date,
  is_active boolean not null default true,
  assigned_by uuid,
  assigned_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (application_id, assessor_id)
);

create table if not exists public.assessment_instruments (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  profession_id uuid references public.professions(id) on delete set null,
  category text default 'umum',
  description text,
  components jsonb not null default '[]'::jsonb,
  version int not null default 1,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.assessor_evaluations (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.credentialing_applications(id) on delete cascade,
  assignment_id uuid not null references public.assessor_assignments(id) on delete cascade,
  assessor_id uuid not null references public.profiles(id) on delete cascade,
  instrument_id uuid references public.assessment_instruments(id) on delete set null,
  status public.evaluation_status_enum not null default 'draft',
  total_score numeric(5,2),
  summary text,
  recommendations text,
  correction_note text,
  corrected_by uuid,
  corrected_at timestamptz,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (assignment_id, instrument_id)
);

create table if not exists public.assessment_details (
  id uuid primary key default gen_random_uuid(),
  evaluation_id uuid not null references public.assessor_evaluations(id) on delete cascade,
  item_key text not null,
  item_name text not null,
  category text,
  max_score numeric(5,2) not null default 100,
  score numeric(5,2),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (evaluation_id, item_key)
);

create table if not exists public.assessment_recommendations (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references public.credentialing_applications(id) on delete cascade,
  assessor_id uuid not null references public.profiles(id) on delete cascade,
  recommendation public.recommendation_enum not null,
  recommendation_summary text,
  recommended_authorities jsonb,
  status text not null default 'draft' check (status in ('draft','diajukan','disetujui','ditolak')),
  decided_by uuid,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clinical_authority_items (
  id uuid primary key default gen_random_uuid(),
  profession_id uuid references public.professions(id) on delete cascade,
  code text not null,
  name text not null,
  description text,
  category text,
  risk_level text default 'standar',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (profession_id, code)
);

create table if not exists public.clinical_authority_decisions (
  id uuid primary key default gen_random_uuid(),
  decision_number text unique,
  application_id uuid not null references public.credentialing_applications(id) on delete cascade,
  decision_type public.decision_type_enum not null default 'penetapan',
  decision_date date not null default current_date,
  effective_date date,
  expiry_date date,
  decided_by uuid,
  approved_by_name text,
  approved_by_position text,
  status public.decision_status_enum not null default 'diterbitkan',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_decisions_application on public.clinical_authority_decisions(application_id);

create table if not exists public.clinical_authority_details (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references public.clinical_authority_decisions(id) on delete cascade,
  application_id uuid not null references public.credentialing_applications(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  authority_item_id uuid not null references public.clinical_authority_items(id) on delete restrict,
  scope_description text,
  status text not null default 'aktif' check (status in ('aktif','berakhir','dicabut')),
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (decision_id, authority_item_id)
);
create index if not exists idx_ca_details_user on public.clinical_authority_details(user_id);
create index if not exists idx_ca_details_decision on public.clinical_authority_details(decision_id);

create table if not exists public.schedules (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  type public.schedule_type_enum not null default 'lainnya',
  audience text not null default 'publik' check (audience in ('publik','asesi','operator','asesor','kepala_puskesmas')),
  application_id uuid references public.credentialing_applications(id) on delete cascade,
  start_time timestamptz not null,
  end_time timestamptz,
  location text,
  description text,
  status text not null default 'terjadwal' check (status in ('terjadwal','berlangsung','selesai','dibatalkan')),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_schedules_start on public.schedules(start_time);

create table if not exists public.appointment_letters (
  id uuid primary key default gen_random_uuid(),
  letter_number text unique not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  application_id uuid references public.credentialing_applications(id) on delete set null,
  decision_id uuid references public.clinical_authority_decisions(id) on delete set null,
  letter_type text not null default 'surat_penugasan_klinis',
  issued_date date not null default current_date,
  effective_date date,
  expiry_date date,
  signatory_name text,
  signatory_position text,
  practice_location text,
  status text not null default 'diterbitkan' check (status in ('diterbitkan','dicabut','berakhir')),
  issued_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_letters_user on public.appointment_letters(user_id);

create table if not exists public.logbooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  authority_detail_id uuid references public.clinical_authority_details(id) on delete set null,
  application_id uuid references public.credentialing_applications(id) on delete set null,
  activity_date date not null,
  activity_title text not null,
  quantity int not null default 1,
  description text,
  evidence_url text,
  status public.logbook_status_enum not null default 'draft',
  submitted_at timestamptz,
  verified_by uuid,
  verified_at timestamptz,
  verification_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_logbooks_user on public.logbooks(user_id);
create index if not exists idx_logbooks_status on public.logbooks(status);

create table if not exists public.logbook_verifications (
  id uuid primary key default gen_random_uuid(),
  logbook_id uuid not null references public.logbooks(id) on delete cascade,
  verifier_id uuid not null references public.profiles(id) on delete cascade,
  action text not null check (action in ('verifikasi','revisi','tolak')),
  note text,
  verified_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_notifications_user on public.notifications(user_id, is_read);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  category text not null default 'pengumuman',
  is_pinned boolean not null default false,
  is_published boolean not null default true,
  publish_at timestamptz not null default now(),
  expires_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.regulations (
  id uuid primary key default gen_random_uuid(),
  number text not null,
  title text not null,
  year int not null,
  category public.regulation_category_enum not null,
  status public.regulation_status_enum not null default 'berlaku',
  summary text,
  relevance text,
  source_url text,
  official_source text,
  notes text,
  is_featured boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.document_metadata (
  id uuid primary key default gen_random_uuid(),
  bucket text not null,
  path text not null,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  category text not null default 'lainnya',
  mime_type text,
  size_bytes bigint,
  created_at timestamptz not null default now()
);
create index if not exists idx_docmeta_owner on public.document_metadata(owner_id);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  user_id uuid,
  user_label text,
  action text not null,
  entity_type text not null,
  entity_id text,
  changes jsonb,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists idx_audit_created on public.audit_logs(created_at desc);
create index if not exists idx_audit_entity on public.audit_logs(entity_type, entity_id);

create table if not exists public.system_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

-- Timestamp otomatis untuk seluruh tabel
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','user_roles','facilities','facility_users','professions',
    'education_records','employment_records','professional_licenses','credentialing_periods',
    'credentialing_applications','credentialing_proposals','applicant_documents','operator_assignments',
    'assessor_assignments','assessment_instruments','assessor_evaluations','assessment_details',
    'assessment_recommendations','clinical_authority_items','clinical_authority_decisions',
    'clinical_authority_details','schedules','appointment_letters','logbooks','announcements',
    'regulations','system_settings']
  loop
    execute format('drop trigger if exists trg_touch_%s on public.%I', t, t);
    execute format('create trigger trg_touch_%s before update on public.%I for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

-- ============================================================================
-- Penyelarasan skema (migration 005 terintegrasi): kolom updated_at user_roles
alter table public.user_roles add column if not exists updated_at timestamptz not null default now();

-- BAGIAN 3 — FUNGSI BANTU (SECURITY DEFINER, dipakai RLS & trigger)
-- ============================================================================

-- Role pengguna aktif
create or replace function public.app_user_role(uid uuid)
returns public.user_role_enum language sql stable security definer set search_path = public as $$
  select role from public.user_roles where user_id = uid and is_active order by created_at limit 1;
$$;

create or replace function public.has_role(uid uuid, r public.user_role_enum)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = uid and role = r and is_active);
$$;

create or replace function public.is_superadmin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'superadmin');
$$;

-- Fasilitas milik pengguna (kepala puskesmas / tenaga)
create or replace function public.user_facility_ids(uid uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select fu.facility_id from public.facility_users fu where fu.user_id = uid;
$$;

create or replace function public.is_facility_head_of(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.facility_users fu
    where fu.user_id = auth.uid() and fu.facility_id = fid and fu.role_in_facility = 'kepala'
  );
$$;

-- Kewenangan melihat satu pengajuan kredensial
create or replace function public.can_view_application(app uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare v boolean; v_fac uuid; v_kp boolean := false;
begin
  if auth.uid() is null then return false; end if;
  if public.is_superadmin() then return true; end if;
  -- pemohon
  select (applicant_id = auth.uid()) into v from public.credentialing_applications where id = app;
  if v is not null and v then return true; end if;
  -- operator yang ditugaskan
  if exists (select 1 from public.operator_assignments oa
             where oa.application_id = app and oa.operator_id = auth.uid() and oa.is_active) then
    return true;
  end if;
  -- asesor yang ditugaskan
  if exists (select 1 from public.assessor_assignments aa
             where aa.application_id = app and aa.assessor_id = auth.uid() and aa.is_active) then
    return true;
  end if;
  -- kepala puskesmas atas fasilitas pemohon
  select facility_id into v_fac from public.credentialing_applications where id = app;
  if v_fac is not null and public.is_facility_head_of(v_fac) then
    return true;
  end if;
  return false;
end $$;

create or replace function public.is_assigned_operator(app uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.operator_assignments
                 where application_id = app and operator_id = auth.uid() and is_active);
$$;

create or replace function public.is_assigned_assessor(app uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.assessor_assignments
                 where application_id = app and assessor_id = auth.uid() and is_active);
$$;

create or replace function public.is_applicant(app uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.credentialing_applications
                 where id = app and applicant_id = auth.uid());
$$;

-- Nilai pengaturan sistem dengan nilai bawaan
create or replace function public.get_setting(skey text, sdefault text default null)
returns text language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  select value->>'value' into v from public.system_settings where key = skey;
  return coalesce(v, sdefault);
end $$;

-- Pengirim notifikasi (hanya untuk trigger / fungsi definer)
create or replace function public.notify(uid uuid, ntype text, ntitle text, nbody text, nlink text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if uid is null then return; end if;
  insert into public.notifications (user_id, type, title, body, link)
  values (uid, ntype, ntitle, nbody, nlink);
end $$;

-- Label status untuk pesan notifikasi
create or replace function public.status_label(s public.application_status_enum)
returns text language sql immutable as $$
  select case s
    when 'draft' then 'Draft'
    when 'diajukan' then 'Diajukan'
    when 'menunggu_verifikasi' then 'Menunggu Verifikasi'
    when 'dalam_pemeriksaan' then 'Dalam Pemeriksaan'
    when 'perlu_perbaikan' then 'Perlu Perbaikan'
    when 'terverifikasi' then 'Terverifikasi'
    when 'menunggu_penilaian' then 'Menunggu Penilaian'
    when 'dalam_penilaian' then 'Dalam Penilaian'
    when 'menunggu_rekomendasi' then 'Menunggu Rekomendasi'
    when 'menunggu_persetujuan' then 'Menunggu Persetujuan'
    when 'disetujui' then 'Disetujui'
    when 'ditolak' then 'Ditolak'
    when 'selesai' then 'Selesai'
    when 'rekredensial' then 'Rekredensial'
  end;
$$;

grant execute on function
  public.app_user_role(uuid), public.has_role(uuid, public.user_role_enum), public.is_superadmin(),
  public.user_facility_ids(uuid), public.is_facility_head_of(uuid), public.can_view_application(uuid),
  public.is_assigned_operator(uuid), public.is_assigned_assessor(uuid), public.is_applicant(uuid),
  public.get_setting(text, text), public.status_label(public.application_status_enum)
to anon, authenticated;
revoke execute on function public.notify(uuid, text, text, text, text) from anon, authenticated;

-- ============================================================================
-- BAGIAN 4 — TRIGGER: PENGGUNA BARU, NOMOR DOKUMEN, AUDIT, NOTIFIKASI
-- ============================================================================

-- 4.1 Profil otomatis saat akun auth dibuat (registrasi asesi / pembuatan akun oleh superadmin)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_username text;
  v_full_name text;
  v_facility uuid;
  v_profession uuid;
  v_nik text;
  v_license text;
begin
  v_username := lower(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)));
  v_full_name := coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), v_username);
  v_nik      := nullif(new.raw_user_meta_data->>'nik', '');

  if not (v_username ~ '^[a-z0-9._-]{3,30}$') then
    raise exception 'Username tidak sah (3-30 karakter: huruf kecil, angka, . _ -).';
  end if;
  if v_nik is not null and exists (select 1 from public.profiles where nik = v_nik) then
    raise exception 'NIK sudah terdaftar. Hubungi pengelola bila ini keliru.';
  end if;

  -- Validasi FK dilakukan lebih awal agar pesan jelas (GoTrue menyembunyikan detail)
  v_facility   := (new.raw_user_meta_data->>'facility_id')::uuid;
  v_profession := (new.raw_user_meta_data->>'profession_id')::uuid;

  insert into public.profiles (id, username, full_name, nik, place_of_birth, date_of_birth, gender,
    address, phone, email, profession_id, facility_id, employment_status, education_level)
  values (
    new.id, v_username, v_full_name, v_nik,
    new.raw_user_meta_data->>'place_of_birth',
    (new.raw_user_meta_data->>'date_of_birth')::date,
    (new.raw_user_meta_data->>'gender')::public.gender_enum,
    new.raw_user_meta_data->>'address',
    new.raw_user_meta_data->>'phone',
    new.raw_user_meta_data->>'contact_email',
    v_profession, v_facility,
    new.raw_user_meta_data->>'employment_status',
    new.raw_user_meta_data->>'education_level'
  );

  -- Keamanan: pendaftaran mandiri SELALU ber-role asesi.
  insert into public.user_roles (user_id, role, is_active) values (new.id, 'asesi', true);

  -- STR (berlaku seumur hidup bagi WNI — Permenkes 13/2025 Ps.138) & SIP (5 tahun)
  if nullif(new.raw_user_meta_data->>'str_number','') is not null then
    insert into public.professional_licenses
      (user_id, license_type, license_number, profession_id, issue_date, expiry_date, issuing_authority)
    values (new.id, 'str', trim(new.raw_user_meta_data->>'str_number'), v_profession,
            (new.raw_user_meta_data->>'str_issue_date')::date,
            (new.raw_user_meta_data->>'str_expiry_date')::date,
            'Konsil Tenaga Medis / Konsil Tenaga Kesehatan Indonesia');
  end if;

  if nullif(new.raw_user_meta_data->>'sip_number','') is not null then
    v_license := upper(trim(new.raw_user_meta_data->>'sip_number'));
    insert into public.professional_licenses
      (user_id, license_type, license_number, profession_id, issue_date, expiry_date, issuing_authority)
    values (new.id, 'sip', v_license,
            v_profession,
            (new.raw_user_meta_data->>'sip_issue_date')::date,
            (new.raw_user_meta_data->>'sip_expiry_date')::date,
            coalesce(nullif(new.raw_user_meta_data->>'sip_issuer',''), 'Dinas Kesehatan Kabupaten Kutai Kartanegara'));
  end if;

  perform public.notify(new.id, 'registrasi', 'Registrasi Berhasil',
    'Selamat datang di KREDENS Kukar. Lengkapi profil dan unggah dokumen persyaratan untuk mengajukan kredensial.', '/asesi/profil');

  -- Tenaga kesehatan di unit (profil keanggotaan fasilitas; role_in_facility='tenaga')
  if v_facility is not null then
    insert into public.facility_users (facility_id, user_id, role_in_facility, is_primary)
    values (v_facility, new.id, 'tenaga', true)
    on conflict (facility_id, user_id) do update set is_primary = true;
  end if;

  return new;
exception
  when unique_violation then
    raise exception 'Username sudah digunakan. Silakan pilih username lain.';
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4.2 Nomor otomatis
create or replace function public.generate_application_number()
returns trigger language plpgsql as $$
begin
  if new.application_number is null or new.application_number = '' then
    new.application_number := 'KRD-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('application_number_seq')::text, 5, '0');
  end if;
  return new;
end $$;

drop trigger if exists trg_app_number on public.credentialing_applications;
create trigger trg_app_number before insert on public.credentialing_applications
  for each row execute function public.generate_application_number();

create or replace function public.generate_decision_number()
returns trigger language plpgsql as $$
begin
  if new.decision_number is null or new.decision_number = '' then
    new.decision_number := 'SKK-' || to_char(now(), 'YYYY') || '-' || lpad(floor(random() * 90000 + 10000)::text, 5, '0');
  end if;
  return new;
end $$;

drop trigger if exists trg_decision_number on public.clinical_authority_decisions;
create trigger trg_decision_number before insert on public.clinical_authority_decisions
  for each row execute function public.generate_decision_number();

-- 4.3 Audit log generik
create or replace function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb; v_new jsonb; v_diff jsonb; v_user uuid; v_label text;
begin
  v_user := auth.uid();
  if TG_OP = 'DELETE' then v_old := to_jsonb(old); v_new := null;
  else v_new := to_jsonb(new); v_old := case when TG_OP = 'UPDATE' then to_jsonb(old) else null end; end if;
  if TG_OP = 'UPDATE' then
    select jsonb_object_agg(key, jsonb_build_array(old_value, new_value)) into v_diff
    from jsonb_each(v_old) as o(key, old_value)
    join jsonb_each(v_new) as n(key, new_value) using (key)
    where o.old_value is distinct from n.new_value
      and key not in ('updated_at','created_at');
  end if;
  if v_user is not null then
    select coalesce(p.full_name, 'user:' || v_user::text) into v_label from public.profiles p where p.id = v_user;
  end if;
  insert into public.audit_logs (user_id, user_label, action, entity_type, entity_id, changes)
  values (
    v_user, v_label,
    TG_OP || ':' || coalesce(v_new->>'status', v_old->>'status', ''),
    TG_TABLE_NAME,
    coalesce(v_new->>'id', v_old->>'id', v_new->>'user_id', v_old->>'user_id', v_new->>'application_id')::text,
    v_diff
  );
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['credentialing_applications','credentialing_proposals','applicant_documents',
    'operator_assignments','assessor_assignments','assessor_evaluations','assessment_recommendations',
    'clinical_authority_decisions','clinical_authority_details','appointment_letters','logbooks',
    'schedules','system_settings','regulations','announcements','assessment_instruments',
    'clinical_authority_items','user_roles','professional_licenses','facilities','professions']
  loop
    execute format('drop trigger if exists trg_audit_%s on public.%I', t, t);
    execute format('create trigger trg_audit_%s after insert or update or delete on public.%I for each row execute function public.audit_row_change()', t, t);
  end loop;
end $$;

-- 4.4 Guard alur status pengajuan (ketepatan alur kredensial)
create or replace function public.guard_application_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_super boolean := public.is_superadmin();
  v_op boolean := public.is_assigned_operator(new.id);
  v_applicant boolean := (new.applicant_id = v_uid);
  v_penetap boolean := false;
  v_penetap_setting text := coalesce(public.get_setting('penetapan_authority','kepala_puskesmas'),'kepala_puskesmas');
begin
  if v_super then
    return new;
  end if;

  if TG_OP = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'Pengajuan baru harus berstatus draft.';
    end if;
    return new;
  end if;

  -- Hak dasar mengubah pengajuan
  if not (v_op or v_applicant) then
    raise exception 'Anda tidak memiliki kewenangan mengubah pengajuan ini.';
  end if;
  if v_applicant and not v_op then
    -- Asesi hanya boleh menyimpan draft dan mengirim (diajukan), serta mengirim ulang setelah perbaikan
    if not ((old.status = 'draft' and new.status in ('draft','diajukan'))
         or (old.status = 'perlu_perbaikan' and new.status = 'diajukan')) then
      raise exception 'Asesi tidak berwenang mengubah status pengajuan pada tahap ini.';
    end if;
    if old.status = 'perlu_perbaikan' and new.status = 'diajukan' and new.revision_request is not null then
      new.revision_request := null;
    end if;
    return new;
  end if;

  -- Operator: validasi transisi status
  if new.status <> old.status then
    case old.status
      when 'diajukan' then
        if new.status not in ('menunggu_verifikasi','dalam_pemeriksaan','perlu_perbaikan','ditolak') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      when 'menunggu_verifikasi' then
        if new.status not in ('dalam_pemeriksaan','terverifikasi','perlu_perbaikan','ditolak') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      when 'dalam_pemeriksaan' then
        if new.status not in ('terverifikasi','perlu_perbaikan','ditolak','menunggu_verifikasi') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      when 'perlu_perbaikan' then
        if new.status not in ('menunggu_verifikasi','dalam_pemeriksaan','terverifikasi') then
          raise exception 'Menunggu asesi melengkapi perbaikan sebelum lanjut.';
        end if;
      when 'terverifikasi' then
        if new.status <> 'menunggu_penilaian' then
          raise exception 'Tetapkan penugasan asesor terlebih dahulu, lalu status menunggu penilaian.';
        end if;
        if not exists (select 1 from public.assessor_assignments aa where aa.application_id = new.id and aa.is_active) then
          raise exception 'Belum ada asesor yang ditugaskan untuk pengajuan ini.';
        end if;
      when 'menunggu_penilaian' then
        if new.status not in ('dalam_penilaian','menunggu_verifikasi') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      when 'dalam_penilaian' then
        if new.status not in ('menunggu_rekomendasi','menunggu_penilaian') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      when 'menunggu_rekomendasi' then
        if new.status <> 'menunggu_persetujuan' then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
        if not exists (select 1 from public.assessment_recommendations ar where ar.application_id = new.id and ar.status = 'diajukan') then
          raise exception 'Rekomendasi penilaian belum dikirim oleh asesor.';
        end if;
      when 'menunggu_persetujuan' then
        if new.status not in ('disetujui','ditolak') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
        if new.status = 'disetujui' then
          if not exists (select 1 from public.clinical_authority_decisions d where d.application_id = new.id and d.status = 'diterbitkan') then
            raise exception 'Catat penetapan kewenangan klinis terlebih dahulu sebelum status disetujui.';
          end if;
        else
          if coalesce(new.rejection_reason,'') = '' then
            raise exception 'Penolakan wajib disertai alasan.';
          end if;
        end if;
      when 'disetujui' then
        if new.status <> 'selesai' then
          raise exception 'Terbitkan surat penugasan klinis terlebih dahulu untuk menyelesaikan pengajuan.';
        end if;
        if not exists (select 1 from public.appointment_letters al where al.application_id = new.id) then
          raise exception 'Belum ada surat penugasan yang diterbitkan.';
        end if;
      when 'selesai' then
        if new.status <> 'rekredensial' then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      else
        raise exception 'Status % tidak dapat diubah lebih lanjut.', old.status;
    end case;
  end if;

  -- Penanda waktu tahapan
  if old.status = 'draft' and new.status = 'diajukan' and new.submitted_at is null then
    new.submitted_at := now();
  end if;
  if new.status in ('terverifikasi') and new.verified_at is null then
    new.verified_at := now();
  end if;
  if new.status in ('menunggu_rekomendasi','menunggu_persetujuan') and new.assessed_at is null then
    new.assessed_at := now();
  end if;
  if new.status = 'disetujui' and new.decided_at is null then
    new.decided_at := now();
  end if;
  if new.status = 'selesai' and new.completed_at is null then
    new.completed_at := now();
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_app_status on public.credentialing_applications;
create trigger trg_guard_app_status before insert or update on public.credentialing_applications
  for each row execute function public.guard_application_status();

-- 4.5 Pembatasan jumlah operator per pengajuan (bawaan: 3, dapat diatur superadmin)
create or replace function public.guard_operator_team_size()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_count int; v_max int;
begin
  if new.is_active then
    select count(*) into v_count from public.operator_assignments
      where application_id = new.application_id and is_active and id <> new.id;
    v_max := coalesce(public.get_setting('operator_team_size','3')::int, 3);
    if v_count + 1 > v_max then
      raise exception 'Tim operator untuk pengajuan ini sudah lengkap (maksimal % operator).', v_max;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_op_team on public.operator_assignments;
create trigger trg_guard_op_team before insert or update on public.operator_assignments
  for each row execute function public.guard_operator_team_size();

-- 4.6 Guard penilaian asesor (koreksi harus melalui prosedur resmi)
create or replace function public.guard_evaluation_edit()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if public.is_superadmin() then return new; end if;
  if new.status <> old.status then
    if old.status = 'draft' and new.status = 'dikirim' then
      new.submitted_at := now();
      return new;
    end if;
    if old.status = 'dikirim' and new.status = 'dikoreksi' then
      if not (public.is_assigned_operator(new.application_id) or public.has_role(v_uid,'operator')) then
        raise exception 'Hanya operator berwenang yang dapat memproses koreksi penilaian.';
      end if;
      if coalesce(new.correction_note,'') = '' then
        raise exception 'Koreksi wajib disertai catatan alasan.';
      end if;
      new.corrected_by := v_uid;
      new.corrected_at := now();
      return new;
    end if;
    if old.status = 'dikoreksi' and new.status = 'dikirim' then
      if new.assessor_id <> v_uid then
        raise exception 'Hanya asesor pemilik penilaian yang dapat mengirim ulang.';
      end if;
      new.submitted_at := now();
      return new;
    end if;
    raise exception 'Transisi status penilaian tidak sah (% -> %).', old.status, new.status;
  end if;
  if old.status in ('dikirim') and to_jsonb(new) is distinct from to_jsonb(old) then
    raise exception 'Penilaian yang sudah dikirim tidak dapat diubah langsung. Gunakan prosedur koreksi.';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_eval on public.assessor_evaluations;
create trigger trg_guard_eval before update on public.assessor_evaluations
  for each row execute function public.guard_evaluation_edit();

-- 4.7 Penetapan kewenangan klinis otomatis menyinkronkan status pengajuan
create or replace function public.sync_status_on_decision()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.decision_type = 'penetapan' and new.status = 'diterbitkan' then
    update public.credentialing_applications
      set status = 'disetujui', decided_at = now(), updated_at = now()
      where id = new.application_id and status = 'menunggu_persetujuan';
  end if;
  return new;
end $$;

drop trigger if exists trg_sync_decision on public.clinical_authority_decisions;
create trigger trg_sync_decision after insert on public.clinical_authority_decisions
  for each row execute function public.sync_status_on_decision();

-- 4.8 Surat penugasan klinis menyelesaikan pengajuan (wajib terbit <= 5 hari kerja sejak penetapan)
create or replace function public.sync_status_on_letter()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.credentialing_applications
    set status = 'selesai', completed_at = now(), updated_at = now()
    where id = new.application_id and status = 'disetujui';
  return new;
end $$;

drop trigger if exists trg_sync_letter on public.appointment_letters;
create trigger trg_sync_letter after insert on public.appointment_letters
  for each row execute function public.sync_status_on_letter();

-- 4.9 Notifikasi otomatis antar pihak
create or replace function public.notify_application_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_op uuid;
begin
  if TG_OP = 'UPDATE' and new.status is distinct from old.status then
    perform public.notify(new.applicant_id, 'status_pengajuan',
      'Status Pengajuan Diperbarui',
      'Pengajuan ' || new.application_number || ' kini berstatus: ' || public.status_label(new.status),
      '/asesi/pengajuan/detail?id=' || new.id);
    if new.status = 'perlu_perbaikan' then
      perform public.notify(new.applicant_id, 'perbaikan', 'Perlu Perbaikan Dokumen/Data',
        coalesce('Catatan: ' || new.revision_request, 'Segera lengkapi dokumen yang diminta.'),
        '/asesi/pengajuan/detail?id=' || new.id);
    end if;
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_notify_app_status on public.credentialing_applications;
create trigger trg_notify_app_status after insert or update on public.credentialing_applications
  for each row execute function public.notify_application_status();

create or replace function public.notify_assignment()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_app record;
begin
  if TG_OP = 'INSERT' then
    select application_number, applicant_id into v_app from public.credentialing_applications where id = new.application_id;
    if TG_TABLE_NAME = 'operator_assignments' then
      perform public.notify(new.operator_id, 'penugasan', 'Penugasan Operator',
        'Anda ditugaskan menangani pengajuan ' || v_app.application_number || '.', '/operator/pengajuan');
      perform public.notify(v_app.applicant_id, 'penugasan', 'Penugasan Operator',
        'Pengajuan Anda kini ditangani oleh operator terkait.', '/asesi/pengajuan/detail?id=' || new.application_id);
    else
      perform public.notify(new.assessor_id, 'penugasan', 'Penugasan Asesor',
        'Anda ditugaskan menilai pengajuan ' || v_app.application_number || '.', '/asesor/penugasan');
      perform public.notify(v_app.applicant_id, 'penugasan', 'Penugasan Asesor',
        'Pengajuan Anda telah ditugaskan kepada asesor penilai.', '/asesi/pengajuan/detail?id=' || new.application_id);
    end if;
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_notify_op_assign on public.operator_assignments;
create trigger trg_notify_op_assign after insert on public.operator_assignments
  for each row execute function public.notify_assignment();

drop trigger if exists trg_notify_as_assign on public.assessor_assignments;
create trigger trg_notify_as_assign after insert on public.assessor_assignments
  for each row execute function public.notify_assignment();

create or replace function public.notify_evaluation_sent()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_app record; v_op record;
begin
  if TG_OP = 'UPDATE' and old.status <> 'dikirim' and new.status = 'dikirim' then
    select application_number, applicant_id into v_app from public.credentialing_applications where id = new.application_id;
    for v_op in select operator_id from public.operator_assignments where application_id = new.application_id and is_active loop
      perform public.notify(v_op.operator_id, 'penilaian', 'Penilaian Dikirim',
        'Asesor telah mengirim hasil penilaian untuk ' || v_app.application_number || '.', '/operator/pengajuan');
    end loop;
    perform public.notify(new.assessor_id, 'penilaian', 'Penilaian Terkirim',
      'Hasil penilaian Anda untuk ' || v_app.application_number || ' telah terkirim.', '/asesor/riwayat');
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_notify_eval on public.assessor_evaluations;
create trigger trg_notify_eval after update on public.assessor_evaluations
  for each row execute function public.notify_evaluation_sent();

create or replace function public.notify_recommendation()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_app record; v_sa record;
begin
  if TG_OP = 'INSERT' then
    select application_number, applicant_id, facility_id into v_app from public.credentialing_applications where id = new.application_id;
    for v_sa in select user_id from public.user_roles where role = 'superadmin' and is_active loop
      perform public.notify(v_sa.user_id, 'rekomendasi', 'Rekomendasi Kewenangan Klinis',
        'Rekomendasi untuk ' || v_app.application_number || ' telah diterbitkan, menunggu penetapan.', '/superadmin/pengajuan');
    end loop;
    perform public.notify(v_app.applicant_id, 'rekomendasi', 'Rekomendasi Diterbitkan',
      'Rekomendasi kewenangan klinis untuk pengajuan Anda telah tersusun.', '/asesi/kredensialing');
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_notify_reco on public.assessment_recommendations;
create trigger trg_notify_reco after insert on public.assessment_recommendations
  for each row execute function public.notify_recommendation();

create or replace function public.notify_decision_letter()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_app record;
begin
  if TG_OP = 'INSERT' then
    select application_number, applicant_id into v_app from public.credentialing_applications where id = new.application_id;
    if TG_TABLE_NAME = 'clinical_authority_decisions' then
      perform public.notify(v_app.applicant_id, 'penetapan', 'Kewenangan Klinis Ditambahkan',
        'Rincian kewenangan klinis untuk pengajuan Anda telah ditetapkan.', '/asesi/kewenangan-klinis');
    else
      perform public.notify(v_app.applicant_id, 'surat', 'Surat Penugasan Klinis Diterbitkan',
        'Surat penugasan klinis telah diterbitkan dan dapat diunduh.', '/asesi/surat-penugasan');
    end if;
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_notify_decision on public.clinical_authority_decisions;
create trigger trg_notify_decision after insert on public.clinical_authority_decisions
  for each row execute function public.notify_decision_letter();

drop trigger if exists trg_notify_letter on public.appointment_letters;
create trigger trg_notify_letter after insert on public.appointment_letters
  for each row execute function public.notify_decision_letter();

create or replace function public.notify_logbook_flow()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_kp record;
begin
  if TG_OP = 'INSERT' then
    -- logbook baru dikirim: beri tahu kepala puskesmas fasilitas asesi
    if new.status = 'dikirim' then
      for v_kp in select fu.user_id from public.facility_users fu
                  join public.profiles p on p.id = new.user_id
                  where fu.facility_id = p.facility_id and fu.role_in_facility = 'kepala' loop
        perform public.notify(v_kp.user_id, 'logbook', 'Logbook Dikirim',
          'Asesi mengirimkan logbook untuk verifikasi.', '/kepala-puskesmas/logbook');
      end loop;
    end if;
  end if;
  if TG_OP = 'UPDATE' and new.status is distinct from old.status and new.status in ('terverifikasi','revisi','ditolak') then
    perform public.notify(new.user_id, 'logbook', 'Status Logbook Diperbarui',
      'Logbook "' || new.activity_title || '" kini berstatus: ' || new.status, '/asesi/logbook');
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_notify_logbook on public.logbooks;
create trigger trg_notify_logbook after insert or update on public.logbooks
  for each row execute function public.notify_logbook_flow();

create or replace function public.notify_logbook_verify()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_owner uuid;
begin
  if TG_OP = 'INSERT' then
    select user_id into v_owner from public.logbooks where id = new.logbook_id;
    perform public.notify(v_owner, 'logbook', 'Verifikasi Logbook',
      case new.action when 'verifikasi' then 'Logbook Anda telah diverifikasi.'
        when 'revisi' then 'Logbook Anda perlu direvisi. Catatan: ' || coalesce(new.note,'-')
        else 'Logbook Anda ditolak. Catatan: ' || coalesce(new.note,'-') end,
      '/asesi/logbook');
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_notify_logbook_verify on public.logbook_verifications;
create trigger trg_notify_logbook_verify after insert on public.logbook_verifications
  for each row execute function public.notify_logbook_verify();

create or replace function public.notify_document_flow()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_op record;
begin
  if TG_OP = 'INSERT' then
    if public.is_applicant(new.application_id) then
      for v_op in select operator_id from public.operator_assignments where application_id = new.application_id and is_active loop
        perform public.notify(v_op.operator_id, 'dokumen', 'Dokumen Baru Diunggah',
          'Asesi mengunggah dokumen ' || new.title || '.', '/operator/pengajuan');
      end loop;
    end if;
  end if;
  if TG_OP = 'UPDATE' and new.status is distinct from old.status and new.status = 'perlu_perbaikan' then
    perform public.notify(new.user_id, 'perbaikan', 'Dokumen Perlu Perbaikan',
      'Dokumen "' || new.title || '" perlu diperbaiki. ' || coalesce(new.verification_note,''), '/asesi/pengajuan/detail?id=' || new.application_id);
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_notify_doc on public.applicant_documents;
create trigger trg_notify_doc after insert or update on public.applicant_documents
  for each row execute function public.notify_document_flow();

create or replace function public.notify_schedule_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid; -- pemilik pengajuan penerima notifikasi jadwal
begin
  if TG_OP = 'INSERT' and new.application_id is not null then
    select applicant_id into v_owner from public.credentialing_applications where id = new.application_id;
    perform public.notify(v_owner, 'jadwal', 'Jadwal Kredensial',
      'Jadwal baru: ' || new.title || '.', '/asesi/jadwal');
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_notify_schedule on public.schedules;
create trigger trg_notify_schedule after insert on public.schedules
  for each row execute function public.notify_schedule_change();

-- ============================================================================
-- BAGIAN 5 — ROW LEVEL SECURITY (RBAC di backend)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.facilities enable row level security;
alter table public.facility_users enable row level security;
alter table public.professions enable row level security;
alter table public.education_records enable row level security;
alter table public.employment_records enable row level security;
alter table public.professional_licenses enable row level security;
alter table public.credentialing_periods enable row level security;
alter table public.credentialing_applications enable row level security;
alter table public.credentialing_proposals enable row level security;
alter table public.applicant_documents enable row level security;
alter table public.operator_assignments enable row level security;
alter table public.assessor_assignments enable row level security;
alter table public.assessment_instruments enable row level security;
alter table public.assessor_evaluations enable row level security;
alter table public.assessment_details enable row level security;
alter table public.assessment_recommendations enable row level security;
alter table public.clinical_authority_items enable row level security;
alter table public.clinical_authority_decisions enable row level security;
alter table public.clinical_authority_details enable row level security;
alter table public.schedules enable row level security;
alter table public.appointment_letters enable row level security;
alter table public.logbooks enable row level security;
alter table public.logbook_verifications enable row level security;
alter table public.notifications enable row level security;
alter table public.announcements enable row level security;
alter table public.regulations enable row level security;
alter table public.document_metadata enable row level security;
alter table public.audit_logs enable row level security;
alter table public.system_settings enable row level security;

-- PROFILES
drop policy if exists p_profiles_select on public.profiles;
create policy p_profiles_select on public.profiles for select to authenticated using (
  id = auth.uid()
  or public.is_superadmin()
  or public.has_role(auth.uid(),'operator')
  or public.has_role(auth.uid(),'asesor')
  or public.has_role(auth.uid(),'kepala_puskesmas')
);
drop policy if exists p_profiles_update_self on public.profiles;
create policy p_profiles_update_self on public.profiles for update to authenticated using (
  id = auth.uid() or public.is_superadmin() or public.has_role(auth.uid(),'operator')
);
drop policy if exists p_profiles_delete on public.profiles;
create policy p_profiles_delete on public.profiles for delete to authenticated using (public.is_superadmin());

-- USER ROLES
drop policy if exists p_roles_select on public.user_roles;
create policy p_roles_select on public.user_roles for select to authenticated using (
  user_id = auth.uid() or public.is_superadmin() or public.has_role(auth.uid(),'operator')
);
drop policy if exists p_roles_write on public.user_roles;
create policy p_roles_write on public.user_roles for all to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

-- FACILITIES (publik untuk halaman registrasi & landing)
drop policy if exists p_facilities_select on public.facilities;
create policy p_facilities_select on public.facilities for select using (true);
drop policy if exists p_facilities_write on public.facilities;
create policy p_facilities_write on public.facilities for all to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

-- FACILITY USERS
drop policy if exists p_fu_select on public.facility_users;
create policy p_fu_select on public.facility_users for select to authenticated using (
  user_id = auth.uid() or public.is_superadmin() or public.has_role(auth.uid(),'operator')
  or public.has_role(auth.uid(),'kepala_puskesmas') or public.has_role(auth.uid(),'asesor')
);
drop policy if exists p_fu_write on public.facility_users;
create policy p_fu_write on public.facility_users for all to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

-- PROFESSIONS
drop policy if exists p_prof_select on public.professions;
create policy p_prof_select on public.professions for select using (true);
drop policy if exists p_prof_write on public.professions;
create policy p_prof_write on public.professions for all to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

-- EDUCATION / EMPLOYMENT
drop policy if exists p_edu_select on public.education_records;
create policy p_edu_select on public.education_records for select to authenticated using (
  user_id = auth.uid() or public.is_superadmin() or public.has_role(auth.uid(),'operator')
  or public.has_role(auth.uid(),'kepala_puskesmas')
);
drop policy if exists p_edu_write on public.education_records;
create policy p_edu_write on public.education_records for all to authenticated using (
  user_id = auth.uid() or public.is_superadmin()
) with check (user_id = auth.uid() or public.is_superadmin());

drop policy if exists p_emp_select on public.employment_records;
create policy p_emp_select on public.employment_records for select to authenticated using (
  user_id = auth.uid() or public.is_superadmin() or public.has_role(auth.uid(),'operator')
  or public.has_role(auth.uid(),'kepala_puskesmas')
);
drop policy if exists p_emp_write on public.employment_records;
create policy p_emp_write on public.employment_records for all to authenticated using (
  user_id = auth.uid() or public.is_superadmin()
) with check (user_id = auth.uid() or public.is_superadmin());

-- PROFESSIONAL LICENSES
drop policy if exists p_lic_select on public.professional_licenses;
create policy p_lic_select on public.professional_licenses for select to authenticated using (
  user_id = auth.uid() or public.is_superadmin() or public.has_role(auth.uid(),'operator')
  or public.has_role(auth.uid(),'kepala_puskesmas')
);
drop policy if exists p_lic_write on public.professional_licenses;
create policy p_lic_write on public.professional_licenses for all to authenticated using (
  user_id = auth.uid() or public.is_superadmin() or public.has_role(auth.uid(),'operator')
) with check (user_id = auth.uid() or public.is_superadmin() or public.has_role(auth.uid(),'operator'));

-- PERIODS
drop policy if exists p_period_select on public.credentialing_periods;
create policy p_period_select on public.credentialing_periods for select using (true);
drop policy if exists p_period_write on public.credentialing_periods;
create policy p_period_write on public.credentialing_periods for all to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

-- APPLICATIONS
drop policy if exists p_app_select on public.credentialing_applications;
create policy p_app_select on public.credentialing_applications for select to authenticated using (
  public.can_view_application(id)
);
drop policy if exists p_app_insert on public.credentialing_applications;
create policy p_app_insert on public.credentialing_applications for insert to authenticated with check (
  applicant_id = auth.uid() and public.has_role(auth.uid(),'asesi')
);
drop policy if exists p_app_update on public.credentialing_applications;
create policy p_app_update on public.credentialing_applications for update to authenticated using (
  public.is_assigned_operator(id)
  or (applicant_id = auth.uid() and status in ('draft','perlu_perbaikan'))
) with check (
  public.is_assigned_operator(id)
  or (applicant_id = auth.uid() and status in ('draft','perlu_perbaikan'))
);
drop policy if exists p_app_delete on public.credentialing_applications;
create policy p_app_delete on public.credentialing_applications for delete to authenticated using (
  public.is_superadmin() or (applicant_id = auth.uid() and status = 'draft')
);

-- PROPOSALS
drop policy if exists p_prop_select on public.credentialing_proposals;
create policy p_prop_select on public.credentialing_proposals for select to authenticated using (
  public.can_view_application(application_id)
);
drop policy if exists p_prop_write on public.credentialing_proposals;
create policy p_prop_write on public.credentialing_proposals for all to authenticated using (
  public.is_assigned_operator(application_id) or public.is_superadmin()
) with check (public.is_assigned_operator(application_id) or public.is_superadmin());

-- APPLICANT DOCUMENTS
drop policy if exists p_doc_select on public.applicant_documents;
create policy p_doc_select on public.applicant_documents for select to authenticated using (
  public.can_view_application(application_id)
);
drop policy if exists p_doc_insert on public.applicant_documents;
create policy p_doc_insert on public.applicant_documents for insert to authenticated with check (
  (user_id = auth.uid() and public.is_applicant(application_id))
  or public.is_assigned_operator(application_id)
  or public.is_superadmin()
);
drop policy if exists p_doc_update on public.applicant_documents;
create policy p_doc_update on public.applicant_documents for update to authenticated using (
  user_id = auth.uid()
  or public.is_assigned_operator(application_id)
  or public.is_superadmin()
) with check (
  user_id = auth.uid()
  or public.is_assigned_operator(application_id)
  or public.is_superadmin()
);
drop policy if exists p_doc_delete on public.applicant_documents;
create policy p_doc_delete on public.applicant_documents for delete to authenticated using (
  user_id = auth.uid() or public.is_assigned_operator(application_id) or public.is_superadmin()
);

-- OPERATOR ASSIGNMENTS
drop policy if exists p_oa_select on public.operator_assignments;
create policy p_oa_select on public.operator_assignments for select to authenticated using (
  public.can_view_application(application_id) or public.has_role(auth.uid(),'operator') or operator_id = auth.uid()
);
drop policy if exists p_oa_write on public.operator_assignments;
create policy p_oa_write on public.operator_assignments for all to authenticated using (
  public.has_role(auth.uid(),'operator') or public.is_superadmin()
) with check (public.has_role(auth.uid(),'operator') or public.is_superadmin());

-- ASSESSOR ASSIGNMENTS
drop policy if exists p_aa_select on public.assessor_assignments;
create policy p_aa_select on public.assessor_assignments for select to authenticated using (
  public.can_view_application(application_id) or assessor_id = auth.uid()
);
drop policy if exists p_aa_write on public.assessor_assignments;
create policy p_aa_write on public.assessor_assignments for all to authenticated using (
  public.has_role(auth.uid(),'operator') or public.is_superadmin() or (assessor_id = auth.uid() and is_active = false)
) with check (public.has_role(auth.uid(),'operator') or public.is_superadmin());

-- ASSESSMENT INSTRUMENTS
drop policy if exists p_ai_select on public.assessment_instruments;
create policy p_ai_select on public.assessment_instruments for select to authenticated using (true);
drop policy if exists p_ai_write on public.assessment_instruments;
create policy p_ai_write on public.assessment_instruments for all to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

-- ASSESSOR EVALUATIONS
drop policy if exists p_eval_select on public.assessor_evaluations;
create policy p_eval_select on public.assessor_evaluations for select to authenticated using (
  assessor_id = auth.uid() or public.can_view_application(application_id)
);
drop policy if exists p_eval_insert on public.assessor_evaluations;
create policy p_eval_insert on public.assessor_evaluations for insert to authenticated with check (
  assessor_id = auth.uid() and public.is_assigned_assessor(application_id)
);
drop policy if exists p_eval_update on public.assessor_evaluations;
create policy p_eval_update on public.assessor_evaluations for update to authenticated using (
  assessor_id = auth.uid()
  or public.is_assigned_operator(application_id)
  or public.is_superadmin()
) with check (
  assessor_id = auth.uid()
  or public.is_assigned_operator(application_id)
  or public.is_superadmin()
);

-- ASSESSMENT DETAILS
drop policy if exists p_ad_select on public.assessment_details;
create policy p_ad_select on public.assessment_details for select to authenticated using (
  exists (select 1 from public.assessor_evaluations e
          where e.id = evaluation_id
            and (e.assessor_id = auth.uid() or public.can_view_application(e.application_id)))
);
drop policy if exists p_ad_write on public.assessment_details;
create policy p_ad_write on public.assessment_details for all to authenticated using (
  exists (select 1 from public.assessor_evaluations e
          where e.id = evaluation_id
            and (e.assessor_id = auth.uid() or public.is_superadmin()))
) with check (
  exists (select 1 from public.assessor_evaluations e
          where e.id = evaluation_id
            and (e.assessor_id = auth.uid() or public.is_superadmin()))
);

-- ASSESSMENT RECOMMENDATIONS
drop policy if exists p_rec_select on public.assessment_recommendations;
create policy p_rec_select on public.assessment_recommendations for select to authenticated using (
  assessor_id = auth.uid() or public.can_view_application(application_id)
);
drop policy if exists p_rec_write on public.assessment_recommendations;
create policy p_rec_write on public.assessment_recommendations for all to authenticated using (
  assessor_id = auth.uid() or public.is_superadmin()
) with check (assessor_id = auth.uid() or public.is_superadmin());

-- CLINICAL AUTHORITY ITEMS
drop policy if exists cai_select on public.clinical_authority_items;
create policy cai_select on public.clinical_authority_items for select to authenticated using (true);
drop policy if exists cai_write on public.clinical_authority_items;
create policy cai_write on public.clinical_authority_items for all to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

-- CLINICAL AUTHORITY DECISIONS (penetapan oleh pejabat berwenang)
drop policy if exists cad_select on public.clinical_authority_decisions;
create policy cad_select on public.clinical_authority_decisions for select to authenticated using (
  public.can_view_application(application_id)
);
drop policy if exists cad_write on public.clinical_authority_decisions;
create policy cad_write on public.clinical_authority_decisions for all to authenticated using (
  public.is_superadmin()
  or (
    coalesce(public.get_setting('penetapan_authority','kepala_puskesmas'),'kepala_puskesmas') = 'kepala_puskesmas'
    and exists (
      select 1 from public.credentialing_applications ca
      where ca.id = application_id and ca.facility_id is not null
        and public.is_facility_head_of(ca.facility_id)
    )
  )
  or (
    coalesce(public.get_setting('penetapan_authority','kepala_puskesmas'),'kepala_puskesmas') = 'dinkes'
    and public.has_role(auth.uid(),'operator')
  )
) with check (
  public.is_superadmin()
  or (
    coalesce(public.get_setting('penetapan_authority','kepala_puskesmas'),'kepala_puskesmas') = 'kepala_puskesmas'
    and exists (
      select 1 from public.credentialing_applications ca
      where ca.id = application_id and ca.facility_id is not null
        and public.is_facility_head_of(ca.facility_id)
    )
  )
  or (
    coalesce(public.get_setting('penetapan_authority','kepala_puskesmas'),'kepala_puskesmas') = 'dinkes'
    and public.has_role(auth.uid(),'operator')
  )
);

-- CLINICAL AUTHORITY DETAILS
drop policy if exists cadet_select on public.clinical_authority_details;
create policy cadet_select on public.clinical_authority_details for select to authenticated using (
  user_id = auth.uid() or public.can_view_application(application_id)
);
drop policy if exists cadet_write on public.clinical_authority_details;
create policy cadet_write on public.clinical_authority_details for all to authenticated using (
  public.is_superadmin()
  or public.has_role(auth.uid(),'operator')
  or (
    coalesce(public.get_setting('penetapan_authority','kepala_puskesmas'),'kepala_puskesmas') = 'kepala_puskesmas'
    and exists (
      select 1 from public.credentialing_applications ca
      where ca.id = application_id and ca.facility_id is not null
        and public.is_facility_head_of(ca.facility_id)
    )
  )
) with check (
  public.is_superadmin()
  or public.has_role(auth.uid(),'operator')
  or (
    coalesce(public.get_setting('penetapan_authority','kepala_puskesmas'),'kepala_puskesmas') = 'kepala_puskesmas'
    and exists (
      select 1 from public.credentialing_applications ca
      where ca.id = application_id and ca.facility_id is not null
        and public.is_facility_head_of(ca.facility_id)
    )
  )
);

-- SCHEDULES (publik utk landing, aksi utk staff)
drop policy if exists p_sched_select on public.schedules;
create policy p_sched_select on public.schedules for select using (
  audience = 'publik' or auth.uid() is not null
);
drop policy if exists p_sched_write on public.schedules;
create policy p_sched_write on public.schedules for all to authenticated using (
  public.is_superadmin() or public.has_role(auth.uid(),'operator')
) with check (public.is_superadmin() or public.has_role(auth.uid(),'operator'));

-- APPOINTMENT LETTERS
drop policy if exists p_letter_select on public.appointment_letters;
create policy p_letter_select on public.appointment_letters for select to authenticated using (
  user_id = auth.uid()
  or public.is_superadmin()
  or public.has_role(auth.uid(),'operator')
  or public.has_role(auth.uid(),'kepala_puskesmas')
  or (application_id is not null and public.can_view_application(application_id))
);
drop policy if exists p_letter_write on public.appointment_letters;
create policy p_letter_write on public.appointment_letters for all to authenticated using (
  public.is_superadmin() or public.has_role(auth.uid(),'operator')
) with check (public.is_superadmin() or public.has_role(auth.uid(),'operator'));

-- LOGBOOKS
drop policy if exists p_log_select on public.logbooks;
create policy p_log_select on public.logbooks for select to authenticated using (
  user_id = auth.uid()
  or public.is_superadmin()
  or public.has_role(auth.uid(),'operator')
  or public.has_role(auth.uid(),'kepala_puskesmas')
);
drop policy if exists p_log_insert on public.logbooks;
create policy p_log_insert on public.logbooks for insert to authenticated with check (
  user_id = auth.uid() and public.has_role(auth.uid(),'asesi')
);
drop policy if exists p_log_update on public.logbooks;
create policy p_log_update on public.logbooks for update to authenticated using (
  user_id = auth.uid()
  or public.is_superadmin()
  or public.has_role(auth.uid(),'operator')
  or public.has_role(auth.uid(),'kepala_puskesmas')
) with check (
  user_id = auth.uid()
  or public.is_superadmin()
  or public.has_role(auth.uid(),'operator')
  or public.has_role(auth.uid(),'kepala_puskesmas')
);
drop policy if exists p_log_delete on public.logbooks;
create policy p_log_delete on public.logbooks for delete to authenticated using (
  user_id = auth.uid() and status = 'draft'
);

-- LOGBOOK VERIFICATIONS
drop policy if exists p_lv_select on public.logbook_verifications;
create policy p_lv_select on public.logbook_verifications for select to authenticated using (
  public.is_superadmin() or public.has_role(auth.uid(),'operator') or public.has_role(auth.uid(),'kepala_puskesmas')
  or exists (select 1 from public.logbooks l where l.id = logbook_id and l.user_id = auth.uid())
);
drop policy if exists p_lv_write on public.logbook_verifications;
create policy p_lv_write on public.logbook_verifications for all to authenticated using (
  public.is_superadmin() or public.has_role(auth.uid(),'operator') or public.has_role(auth.uid(),'kepala_puskesmas')
) with check (
  public.is_superadmin() or public.has_role(auth.uid(),'operator') or public.has_role(auth.uid(),'kepala_puskesmas')
);

-- NOTIFICATIONS
drop policy if exists p_notif_select on public.notifications;
create policy p_notif_select on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists p_notif_update on public.notifications;
create policy p_notif_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists p_notif_delete on public.notifications;
create policy p_notif_delete on public.notifications for delete to authenticated using (user_id = auth.uid());

-- ANNOUNCEMENTS (publik utk terbit, staff utk kelola)
drop policy if exists p_ann_select on public.announcements;
create policy p_ann_select on public.announcements for select using (
  (is_published and (expires_at is null or expires_at > now()))
  or (auth.uid() is not null and (public.is_superadmin() or public.has_role(auth.uid(),'operator')))
);
drop policy if exists p_ann_write on public.announcements;
create policy p_ann_write on public.announcements for all to authenticated using (
  public.is_superadmin() or public.has_role(auth.uid(),'operator')
) with check (public.is_superadmin() or public.has_role(auth.uid(),'operator'));

-- REGULATIONS (publik baca, superadmin kelola)
drop policy if exists p_reg_select on public.regulations;
create policy p_reg_select on public.regulations for select using (true);
drop policy if exists p_reg_write on public.regulations;
create policy p_reg_write on public.regulations for all to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

-- DOCUMENT METADATA
drop policy if exists p_dm_select on public.document_metadata;
create policy p_dm_select on public.document_metadata for select to authenticated using (
  owner_id = auth.uid() or public.is_superadmin() or public.has_role(auth.uid(),'operator')
);
drop policy if exists p_dm_write on public.document_metadata;
create policy p_dm_write on public.document_metadata for all to authenticated using (
  owner_id = auth.uid() or public.is_superadmin()
) with check (owner_id = auth.uid() or public.is_superadmin());

-- AUDIT LOGS (hanya superadmin, tulis hanya via trigger)
drop policy if exists p_audit_select on public.audit_logs;
create policy p_audit_select on public.audit_logs for select to authenticated using (public.is_superadmin());

-- SYSTEM SETTINGS
drop policy if exists p_set_select_auth on public.system_settings;
create policy p_set_select_auth on public.system_settings for select to authenticated using (true);
drop policy if exists p_set_select_public on public.system_settings;
create policy p_set_select_public on public.system_settings for select to anon using (
  key in ('pic_info','app_info','landing_info')
);
drop policy if exists p_set_write on public.system_settings;
create policy p_set_write on public.system_settings for all to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

-- ============================================================================
-- BAGIAN 6 — SUPABASE STORAGE (bucket privat + kebijakan akses)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('documents', 'documents', false, 10485760, array[
    'application/pdf','image/jpeg','image/png','image/webp',
    'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
  on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('profile-photos', 'profile-photos', false, 2097152, array['image/jpeg','image/png','image/webp'])
  on conflict (id) do update set file_size_limit = excluded.file_size_limit;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('letters', 'letters', false, 10485760, array['application/pdf','image/jpeg','image/png'])
  on conflict (id) do update set file_size_limit = excluded.file_size_limit;

-- Struktur path: documents/{owner_uuid}/application_{appId}/{nama-file}
create or replace function public.storage_owner_of(obj_path text)
returns uuid language sql immutable as $$
  select case
    when coalesce(obj_path, '') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(/|$)'
    then split_part(obj_path, '/', 1)::uuid
    else null
  end;
$$;

drop policy if exists "documents read" on storage.objects;
create policy "documents read" on storage.objects for select to authenticated using (
  bucket_id = 'documents' and (
    public.storage_owner_of(name) = auth.uid()
    or public.is_superadmin()
    or public.has_role(auth.uid(),'operator')
    or public.has_role(auth.uid(),'asesor')
    or public.has_role(auth.uid(),'kepala_puskesmas')
  )
);

drop policy if exists "documents insert" on storage.objects;
create policy "documents insert" on storage.objects for insert to authenticated with check (
  bucket_id in ('documents','letters')
  and public.storage_owner_of(name) = auth.uid()
  and (public.has_role(auth.uid(),'asesi') or public.has_role(auth.uid(),'operator') or public.has_role(auth.uid(),'superadmin'))
);

drop policy if exists "documents update" on storage.objects;
create policy "documents update" on storage.objects for update to authenticated using (
  bucket_id in ('documents','profile-photos','letters')
  and (public.storage_owner_of(name) = auth.uid() or public.is_superadmin())
);

drop policy if exists "documents delete" on storage.objects;
create policy "documents delete" on storage.objects for delete to authenticated using (
  bucket_id in ('documents','profile-photos','letters')
  and (public.storage_owner_of(name) = auth.uid() or public.is_superadmin())
);

drop policy if exists "photos read" on storage.objects;
create policy "photos read" on storage.objects for select to authenticated using (
  bucket_id = 'profile-photos' and (
    public.storage_owner_of(name) = auth.uid() or public.is_superadmin()
    or public.has_role(auth.uid(),'operator') or public.has_role(auth.uid(),'kepala_puskesmas')
    or public.has_role(auth.uid(),'asesor')
  )
);

drop policy if exists "photos insert" on storage.objects;
create policy "photos insert" on storage.objects for insert to authenticated with check (
  bucket_id = 'profile-photos' and public.storage_owner_of(name) = auth.uid()
);

drop policy if exists "letters read" on storage.objects;
create policy "letters read" on storage.objects for select to authenticated using (
  bucket_id = 'letters' and (
    public.storage_owner_of(name) = auth.uid() or public.is_superadmin()
    or public.has_role(auth.uid(),'operator') or public.has_role(auth.uid(),'kepala_puskesmas')
  )
);

-- ============================================================================
-- BAGIAN 7 — SEED DATA REFERENSI
-- ============================================================================

-- 7.1 Profesi (UU 17/2023: tenaga medis & tenaga kesehatan)
insert into public.professions (code, name, category) values
  -- Tenaga Medis (UU 17/2023 Pasal 177)
  ('DR',    'Dokter',                                   'tenaga_medis'),
  ('DGM',   'Dokter Gigi',                              'tenaga_medis'),
  ('DRSP',  'Dokter Spesialis',                         'tenaga_medis'),
  ('DGMSP', 'Dokter Gigi Spesialis',                    'tenaga_medis'),
  ('APT',   'Apoteker',                                 'tenaga_medis'),
  -- Tenaga Kesehatan (UU 17/2023 Pasal 198; profesi ber-STR/SIP)
  ('SLT',   'Perawat',                                  'tenaga_kesehatan'),
  ('BDN',   'Bidan',                                    'tenaga_kesehatan'),
  ('GZI',   'Ahli Gizi',                                'tenaga_kesehatan'),
  ('TLM',   'Ahli Teknologi Laboratorium Medik',         'tenaga_kesehatan'),
  ('RAD',   'Ahli Teknologi Radiologi',                 'tenaga_kesehatan'),
  ('GKM',   'Tenaga Kesehatan Masyarakat Segi Kesehatan Lingkungan', 'tenaga_kesehatan'),
  ('TKKSK', 'Tenaga Kesehatan Masyarakat Segi Kesehatan Kerja',      'tenaga_kesehatan'),
  ('TKKPK', 'Tenaga Kesehatan Masyarakat Segi Penyuluhan Kesehatan', 'tenaga_kesehatan'),
  ('TKKPB', 'Tenaga Kesehatan Masyarakat Segi Kesehatan Perilaku',   'tenaga_kesehatan'),
  ('FTS',   'Fisioterapis',                             'tenaga_kesehatan'),
  ('OKT',   'Okupasi Terapis',                          'tenaga_kesehatan'),
  ('TWI',   'Terapis Wicara',                           'tenaga_kesehatan'),
  ('RFO',   'Refraksionis Optisi',                      'tenaga_kesehatan'),
  ('PGM',   'Perekam Medis dan Informasi Kesehatan',    'tenaga_kesehatan'),
  ('FRM',   'Tenaga Teknis Kefarmasian',                'tenaga_kesehatan')
on conflict (code) do update
  set name = excluded.name,
      category = excluded.category,
      is_active = true;

-- 7.2 Fasilitas awal (32 Puskesmas di 20 kecamatan Kukar — nama sesuai menu
--     Puskesmas dinkes.kukarkab.go.id; 5 baris [?] kecamatan masih inferensi;
--     disesuaikan melalui menu Fasilitas / import CSV oleh Superadmin)
insert into public.facilities (code, name, type, sub_district, address, notes) values
  -- Wilayah Pantai
  ('PKM-SJA','Puskesmas Samboja',       'puskesmas','Samboja',        null, 'Wilayah Pantai'),
  ('PKM-SMK','Puskesmas Sungai Merdeka', 'puskesmas','Samboja',        null, 'Wilayah Pantai [? kecamatan: Samboja/Samboja Barat]'),
  ('PKM-SJB','Puskesmas Handil Baru',    'puskesmas','Samboja Barat',  null, 'Wilayah Pantai [? kecamatan: Samboja Barat/Samboja]'),
  ('PKM-MJW','Puskesmas Muara Jawa',     'puskesmas','Muara Jawa',     null, 'Wilayah Pantai'),
  ('PKM-SSG','Puskesmas Sanga-sanga',    'puskesmas','Sanga-Sanga',    null, 'Wilayah Pantai'),
  ('PKM-MBD','Puskesmas Muara Badak',    'puskesmas','Muara Badak',    null, 'Wilayah Pantai'),
  ('PKM-BRB','Puskesmas Badak Baru',     'puskesmas','Muara Badak',    null, 'Wilayah Pantai'),
  ('PKM-ANG','Puskesmas Sungai Meriam',  'puskesmas','Anggana',        null, 'Wilayah Pantai'),
  ('PKM-MKY','Puskesmas Marangkayu',     'puskesmas','Marangkayu',     null, 'Wilayah Pantai'),
  ('PKM-PRG','Puskesmas Perangat',       'puskesmas','Marangkayu',     null, 'Wilayah Pantai'),
  -- Wilayah Tengah
  ('PKM-TGR','Puskesmas Mangkurawang',   'puskesmas','Tenggarong',     null, 'Wilayah Tengah'),
  ('PKM-RPM','Puskesmas Rapak Mahang',   'puskesmas','Tenggarong',     null, 'Wilayah Tengah'),
  ('PKM-LIH','Puskesmas Loa Ipuh',       'puskesmas','Tenggarong',     null, 'Wilayah Tengah'),
  ('PKM-TSB','Puskesmas Separi III',     'puskesmas','Tenggarong Seberang', null, 'Wilayah Tengah'),
  ('PKM-TDM','Puskesmas Teluk Dalam',    'puskesmas','Tenggarong Seberang', null, 'Wilayah Tengah'),
  ('PKM-SBL','Puskesmas Sebulu I',       'puskesmas','Sebulu',         null, 'Wilayah Tengah'),
  ('PKM-SBL2','Puskesmas Sebulu II',     'puskesmas','Sebulu',         null, 'Wilayah Tengah'),
  ('PKM-LKL','Puskesmas Loa Kulu',       'puskesmas','Loa Kulu',       null, 'Wilayah Tengah'),
  ('PKM-LJN','Puskesmas Loa Janan',      'puskesmas','Loa Janan',     null, 'Wilayah Tengah'),
  ('PKM-LDR','Puskesmas Loa Duri',       'puskesmas','Loa Janan',     null, 'Wilayah Tengah'),
  ('PKM-BTU','Puskesmas Batuah',         'puskesmas','Loa Janan',     null, 'Wilayah Tengah'),
  ('PKM-JGJ','Puskesmas Jonggon Jaya',   'puskesmas','Loa Janan Ilir', null, 'Wilayah Tengah [? kecamatan: Loa Janan Ilir/Loa Janan]'),
  -- Wilayah Hulu
  ('PKM-KBG','Puskesmas Kota Bangun',    'puskesmas','Kota Bangun',    null, 'Wilayah Hulu'),
  ('PKM-KBD','Puskesmas Rimba Ayu',      'puskesmas','Kota Bangun Darat', null, 'Wilayah Hulu [? kecamatan: Kota Bangun Darat/Loa Kulu]'),
  ('PKM-MMT','Puskesmas Muara Muntai',   'puskesmas','Muara Muntai',   null, 'Wilayah Hulu'),
  ('PKM-MWS','Puskesmas Muara Wis',      'puskesmas','Muara Wis',      null, 'Wilayah Hulu'),
  ('PKM-BJD','Puskesmas Bunga Jadi',     'puskesmas','Loa Janan Ilir', null, 'Wilayah Hulu [? kecamatan: Loa Janan Ilir/Loa Janan]'),
  ('PKM-MKM','Puskesmas Muara Kaman',    'puskesmas','Muara Kaman',    null, 'Wilayah Hulu'),
  ('PKM-KNH','Puskesmas Kahala',         'puskesmas','Kenohan',       null, 'Wilayah Hulu'),
  ('PKM-KJG','Puskesmas Kembang Janggut','puskesmas','Kembang Janggut', null, 'Wilayah Hulu'),
  ('PKM-TBG','Puskesmas Tabang',         'puskesmas','Tabang',        null, 'Wilayah Hulu'),
  ('PKM-RTB','Puskesmas Ritan Baru',     'puskesmas','Tabang',        null, 'Wilayah Hulu')
on conflict (code) do update
  set name        = excluded.name,
      type        = excluded.type,
      sub_district = excluded.sub_district,
      notes       = case when facilities.notes is null or facilities.notes like 'Seed awal%'
                         then excluded.notes else facilities.notes end,
      is_active   = true;

-- 7.2b Fasilitas non-Puskesmas (pilihan umum formulir registrasi)
insert into public.facilities (code, name, type, sub_district, address, notes) values
  ('DINKES',  'Dinas Kesehatan Kabupaten Kutai Kartanegara', 'dinas_kesehatan', 'Tenggarong',
     'Jl. Cut Nyak Dien No.33 Kel. Melayu, Kec. Tenggarong, Kab. Kutai Kartanegara, Kalimantan Timur 75513',
     'Untuk Operator Dinkes / Asesor / Superadmin'),
  ('KLN-UMM', 'Klinik (unit belum terdaftar — pilih sementara)', 'klinik', null, null,
     'Pilihan umum; Superadmin dapat menambahkan klinik tertentu via menu Fasilitas'),
  ('APK-UMM', 'Apotek (unit belum terdaftar — pilih sementara)', 'apotek', null, null,
     'Pilihan umum; Superadmin dapat menambahkan apotek tertentu via menu Fasilitas'),
  ('PRM-UMM', 'Tempat Praktik Mandiri (izin SIP mandiri)', 'praktik_mandiri', null, null,
     'Praktik mandiri sesuai STR & SIP — tidak di lingkungan fasilitas (PP 28/2024 Ps.743 ayat 5)'),
  ('BLK-UMM', 'Balai Kesehatan / Platkes', 'balai_kesehatan', null, null,
     'Pilihan umum; Superadmin dapat menambahkan unit tertentu via menu Fasilitas')
on conflict (code) do update
  set name = excluded.name, type = excluded.type, is_active = true;

-- 7.3 Periode kredensial contoh
insert into public.credentialing_periods (code, name, start_date, end_date, status, description) values
  ('PER-2026-1','Periode Kredensial Semester I 2026', date_trunc('year', current_date)::date, (date_trunc('year', current_date) + interval '6 months - 1 day')::date, 'aktif',
   'Periode pengajuan kredensial dan rekredensial semester pertama.')
on conflict (code) do nothing;

-- 7.4 Pengaturan sistem
insert into public.system_settings (key, value, description) values
  ('app_info', '{"name":"KREDENS Kukar","full_name":"Kredensial Tenaga Medis dan Tenaga Kesehatan Kabupaten Kutai Kartanegara","organization":"Dinas Kesehatan Kabupaten Kutai Kartanegara","address":"Jl. Cut Nyak Dien No.33 Kel. Melayu, Kec. Tenggarong, Kab. Kutai Kartanegara, Kalimantan Timur 75513"}'::jsonb,
   'Identitas aplikasi yang tampil di landing page dan footer'),
  ('pic_info', '{"items":[{"name":"Tim Pengelola KREDENS","role":"PIC Kredensial","phone":"0541-XXXXXXX","email":"dinkes@kukarkab.go.id","unit":"Bidang Pelayanan Kesehatan - Dinas Kesehatan Kutai Kartanegara"}]}'::jsonb,
   'Informasi PIC/kontak pengelola yang tampil pada halaman PIC (dapat diatur Superadmin)'),
  ('operator_team_size', '{"value":"3"}'::jsonb, 'Jumlah operator per pengajuan (bawaan 3, dapat diubah kebijakan)'),
  ('penetapan_authority', '{"value":"kepala_puskesmas"}'::jsonb,
   'Pejabat penetap kewenangan klinis: kepala_puskesmas (Permenkes 13/2025 Ps.178 ayat 5) atau dinkes'),
  ('authority_validity_years', '{"value":"5"}'::jsonb, 'Masa berlaku kewenangan klinis dalam tahun (Permenkes 13/2025 Ps.180 ayat 1: 5 tahun)'),
  ('rekredensial_reminder_months', '{"value":"6"}'::jsonb, 'Pengingat rekredensial N bulan sebelum berakhir'),
  ('letter_issued_days', '{"value":"5"}'::jsonb, 'Batas hari kerja penerbitan surat penugasan klinis setelah kredensial (Permenkes 13/2025 Ps.180 ayat 8)')
on conflict (key) do nothing;

-- 7.5 Regulasi terverifikasi (dicek terhadap sumber resmi per Desember 2025)
-- Indeks unik agar seed tahan dijalankan ulang (on conflict do nothing efektif)
create unique index if not exists uq_regulations_number on public.regulations(number);
insert into public.regulations (number, title, year, category, status, summary, relevance, source_url, official_source, notes) values
  ('UU No. 17 Tahun 2023',
   'Undang-Undang Nomor 17 Tahun 2023 tentang Kesehatan',
   2023, 'undang_undang', 'berlaku',
   'Undang-undang omnibus bidang kesehatan yang mengatur penyelenggaraan kesehatan, termasuk Sumber Daya Manusia Kesehatan (Tenaga Medis dan Tenaga Kesehatan), Puskesmas, dan fasilitas pelayanan kesehatan.',
   'Pasal 182: Puskesmas didukung sumber daya manusia yang kompeten dan profesional berupa Tenaga Medis, Tenaga Kesehatan, dan tenaga pendukung. Pasal 290: pelimpahan kewenangan (mandat dan delegatif) antar Tenaga Medis/Tenaga Kesehatan. Pasal 291: kewajiban mematuhi standar profesi, standar pelayanan, dan standar prosedur operasional. Catatan: istilah "kredensial" dalam UU ini disebut pada Pasal 238 ayat (4) untuk pendaftaran dan kredensial tenaga cadangan Kesehatan; pengaturan rinci kredensial diatur pada peraturan pelaksana (PP 28/2024 dan Permenkes 13/2025).',
   'https://peraturan.bpk.go.id/Details/258028/uu-no-17-tahun-2023',
   'JDIH BPK RI / Salinan resmi Kemkes.go.id', 'Diverifikasi Desember 2025 dari salinan resmi.'),
  ('PP No. 28 Tahun 2024',
   'Peraturan Pemerintah Nomor 28 Tahun 2024 tentang Peraturan Pelaksanaan Undang-Undang Nomor 17 Tahun 2023 tentang Kesehatan',
   2024, 'peraturan_pemerintah', 'berlaku',
   'Peraturan pelaksanaan UU Kesehatan yang mengatur penyelenggaraan kesehatan secara rinci, termasuk kewenangan klinis Tenaga Medis dan Tenaga Kesehatan di fasilitas pelayanan kesehatan.',
   'Pasal 743: (1) Tenaga Medis dan Tenaga Kesehatan tertentu memberikan Pelayanan Kesehatan di Fasyankes sesuai kewenangan klinis; (3) kewenangan klinis diberikan setelah melalui kredensial; (4) kewenangan klinis ditetapkan oleh pimpinan Fasilitas Pelayanan Kesehatan; (5) dikecualikan bagi yang menjalankan praktik mandiri sesuai STR dan SIP. Penjelasan Pasal 743: definisi kredensial ("proses evaluasi terhadap Tenaga Medis atau Tenaga Kesehatan tertentu untuk menentukan kelayakan diberikan kewenangan klinis / clinical privilege") dan kewenangan klinis ("kewenangan ... untuk melakukan pelayanan medik dan/atau Pelayanan Kesehatan tertentu dalam lingkungan Fasilitas Pelayanan Kesehatan untuk suatu periode tertentu yang dilaksanakan berdasarkan penugasan klinis"). Pasal 744: pelayanan di luar kewenangan dalam keadaan tertentu (ketiadaan nakes ditetapkan kepala dinas kesehatan kab/kota, kebutuhan program pemerintah, kegawatdaruratan, KLB/wabah/bencana).',
   'https://peraturan.bpk.go.id/Details/294077/pp-no-28-tahun-2024',
   'JDIH BPK RI', 'Diverifikasi Desember 2025 dari teks resmi PP 28/2024.'),
  ('Permenkes No. 19 Tahun 2024',
   'Peraturan Menteri Kesehatan Nomor 19 Tahun 2024 tentang Penyelenggaraan Pusat Kesehatan Masyarakat (Puskesmas)',
   2024, 'permenkes', 'berlaku',
   'Mengatur tugas, fungsi, dan wewenang Puskesmas; persyaratan, perizinan, dan registrasi; peningkatan mutu pelayanan kesehatan; serta pemenuhan SDM Puskesmas.',
   'Rujukan konteks penyelenggaraan Puskesmas: fungsi Pelayanan Kesehatan primer, pemenuhan SDM yang kompeten, dan peningkatan mutu pelayanan. Ketentuan kredensial dan kewenangan klinis tenaga di Puskesmas mengacu pada PP 28/2024 dan Permenkes 13/2025.',
   'https://jdih.kemkes.go.id/documents/peraturan-menteri-kesehatan-nomor-19-tahun-2024',
   'JDIH Kementerian Kesehatan', 'Diverifikasi Desember 2025. Nomor pasal kredensial tidak dikutip karena tidak diatur eksplisit dalam permenkes ini.'),
  ('Permenkes No. 13 Tahun 2025',
   'Peraturan Menteri Kesehatan Nomor 13 Tahun 2025 tentang Pengelolaan Sumber Daya Manusia Kesehatan',
   2025, 'permenkes', 'berlaku',
   'Konsolidasi pengelolaan SDM Kesehatan: perencanaan, pengadaan (pendidikan), perizinan (STR dan SIP), pendayagunaan, peningkatan mutu, dan kesejahteraan. Mulai berlaku 3 November 2025 dan mencabut 61 peraturan lama (Pasal 309).',
   'Pasal 176: Tenaga Medis/Tenaga Kesehatan memberikan pelayanan di Fasyankes (Rumah Sakit, Puskesmas, klinik, balai kesehatan, praktik mandiri) sesuai kewenangan klinis; kewenangan klinis diberikan setelah melalui kredensial. Pasal 178: penyelenggaraan kredensial di Puskesmas dilakukan oleh Tim Ad hoc Kredensial dinas kesehatan kabupaten/kota yang ditetapkan kepala dinas kesehatan; tim memberikan rekomendasi kewenangan klinis kepada pimpinan Puskesmas; pimpinan Puskesmas berwenang penuh menetapkan kewenangan klinis dengan mempertimbangkan hasil rekomendasi tim (ayat 5). Pasal 180: kewenangan klinis berlaku 5 (lima) tahun dan dilanjutkan rekredensial (ayat 1-3); rekredensial dapat dipercepat pada kondisi tertentu (ayat 4); penilaian kredensial meliputi kualifikasi pendidikan, STR dan SIP, kesehatan fisik dan mental, riwayat malpraktik, riwayat pelanggaran etik/disiplin profesi, dan riwayat pekerjaan; penilaian rekredensial ditambah kecukupan SKP (ayat 5-6); kewenangan klinis diberikan dalam bentuk surat penugasan klinis yang dilampirkan rincian kewenangan klinis dan keterangan tempat praktik serta diterbitkan paling lama 5 hari kerja setelah kredensial/rekredensial (ayat 7-8); kredensial dan rekredensial wajib dilaporkan melalui sistem informasi kesehatan (ayat 9). Pasal 181: keberatan atas hasil penetapan diajukan kepada Menteri melalui Direktur Jenderal. Pasal 138: STR bagi Tenaga Medis/Tenaga Kesehatan WNI berlaku seumur hidup. Pasal 305 ayat (2): Fasyankes dan dinas kesehatan kab/kota wajib menyesuaikan penyelenggaraan kredensial dan rekredensial sesuai aturan baru paling lama 6 bulan.',
   'https://jdih.kemkes.go.id/documents/peraturan-menteri-kesehatan-nomor-13-tahun-2025',
   'JDIH Kementerian Kesehatan', 'Diverifikasi Desember 2025 dari teks resmi Permenkes 13/2025. Dasar alur kerja platform KREDENS Kukar.')
on conflict do nothing;

-- 7.6 Instrumen penilaian (aspek sesuai Permenkes 13/2025 Pasal 180 ayat (5)-(6))
insert into public.assessment_instruments (code, name, profession_id, category, description, components) values
  ('INS-KRD-UMUM','Instrumen Penilaian Kredensial (Umum)', null, 'umum',
   'Aspek penilaian kredensial mengacu pada Permenkes No. 13 Tahun 2025 Pasal 180 ayat (5): kualifikasi pendidikan; STR dan SIP; kesehatan fisik dan mental; riwayat malpraktik; riwayat pelanggaran etik dan/atau disiplin profesi; dan riwayat pekerjaan.',
   '[{"key":"pendidikan","title":"Kualifikasi Pendidikan","items":[{"key":"pendidikan_1","name":"Kepemilikan ijazah/sertifikat profesi yang sesuai profesi","max_score":20},{"key":"pendidikan_2","name":"Kesesuaian bidang kompetensi dengan profesi yang diajukan","max_score":20}]},{"key":"str_sip","title":"STR dan SIP","items":[{"key":"str_sip_1","name":"STR aktif dan sah","max_score":15},{"key":"str_sip_2","name":"SIP aktif sesuai tempat praktik","max_score":15}]},{"key":"kesehatan","title":"Kesehatan Fisik dan Mental","items":[{"key":"kesehatan_1","name":"Surat keterangan sehat/siap bekerja","max_score":10}]},{"key":"malpraktik","title":"Riwayat Malpraktik","items":[{"key":"malpraktik_1","name":"Tidak terdapat riwayat malpraktik","max_score":10}]},{"key":"etik","title":"Riwayat Pelanggaran Etik/Disiplin Profesi","items":[{"key":"etik_1","name":"Tidak terdapat riwayat pelanggaran etik/disiplin profesi","max_score":5}]},{"key":"pekerjaan","title":"Riwayat Pekerjaan","items":[{"key":"pekerjaan_1","name":"Pengalaman kerja relevan di fasilitas pelayanan kesehatan","max_score":5}]}]'::jsonb)
on conflict (code) do nothing;

insert into public.assessment_instruments (code, name, profession_id, category, description, components) values
  ('INS-RKR-UMUM','Instrumen Penilaian Rekredensial (Umum)', null, 'umum',
   'Aspek penilaian rekredensial mengacu pada Permenkes No. 13 Tahun 2025 Pasal 180 ayat (6): ditambah kecukupan SKP (Satuan Kredit Profesi).',
   '[{"key":"pendidikan","title":"Kualifikasi Pendidikan","items":[{"key":"pendidikan_1","name":"Kepemilikan ijazah/sertifikat profesi yang sesuai","max_score":15}]},{"key":"str_sip","title":"STR dan SIP","items":[{"key":"str_sip_1","name":"STR aktif (berlaku seumur hidup bagi WNI)","max_score":10},{"key":"str_sip_2","name":"SIP aktif yang diperpanjang setiap 5 tahun","max_score":10}]},{"key":"skp","title":"Kecukupan SKP","items":[{"key":"skp_1","name":"Bukti pemenuhan kecukupan SKP untuk perpanjangan SIP","max_score":20}]},{"key":"kesehatan","title":"Kesehatan Fisik dan Mental","items":[{"key":"kesehatan_1","name":"Surat keterangan sehat/siap bekerja","max_score":10}]},{"key":"malpraktik","title":"Riwayat Malpraktik","items":[{"key":"malpraktik_1","name":"Tidak terdapat riwayat malpraktik selama periode berjalan","max_score":15}]},{"key":"etik","title":"Riwayat Pelanggaran Etik/Disiplin Profesi","items":[{"key":"etik_1","name":"Tidak terdapat riwayat pelanggaran etik/disiplin profesi","max_score":10}]},{"key":"pekerjaan","title":"Riwayat Pekerjaan & Logbook","items":[{"key":"pekerjaan_1","name":"Riwayat pekerjaan dan pelaksanaan kewenangan klinis (logbook)","max_score":10}]}]'::jsonb)
on conflict (code) do nothing;

-- 7.7 Contoh item kewenangan klinis (dapat disesuaikan kebijakan Dinkes Kukar)
insert into public.clinical_authority_items (profession_id, code, name, description, category) values
  ((select id from public.professions where code='DR'), 'DR-01','Pelayanan medis dasar rawat jalan','Pemeriksaan, diagnosis, dan tatalaksana awal kondisi umum di Puskesmas','klinis'),
  ((select id from public.professions where code='DR'), 'DR-02','Tatalaksana gawat darurat dasar','Resusitasi awal dan stabilisasi kondisi gawat darurat sesuai kompetensi','gawat_darurat'),
  ((select id from public.professions where code='DR'), 'DR-03','Tindakan bedah minor','Perawatan luka, irigasi, dan tindakan bedah minor sesuai standar','klinis'),
  ((select id from public.professions where code='DGM'), 'DGM-01','Pelayanan kesehatan gigi dan mulut','Skaling, perawatan karies, dan pelayanan gigi dasar','klinis'),
  ((select id from public.professions where code='SLT'), 'SLT-01','Asuhan keperawatan dasar','Asuhan keperawatan rawat jalan dan inap sesuai standar profesi','klinis'),
  ((select id from public.professions where code='SLT'), 'SLT-02','Tindakan keperawatan gawat darurat','Triage, pengambilan tindakan awal gawat darurat, dan keterampilan BHD','gawat_darurat'),
  ((select id from public.professions where code='BDN'), 'BDN-01','Asuhan kebidanan normal','Antenatal, persalinan normal, nifas, KB, dan neonatus sesuai standar','klinis'),
  ((select id from public.professions where code='BDN'), 'BDN-02','Deteksi dan rujukan komplikasi','Deteksi dini komplikasi kebidanan dan rujukan tepat','gawat_darurat'),
  ((select id from public.professions where code='GZI'), 'GZI-01','Asuhan gizi klinis','Penilaian status gizi dan asuhan gizi pada pasien rawat jalan/inap','klinis'),
  ((select id from public.professions where code='FRM'), 'FRM-01','Pelayanan kefarmasian klinis','Pelayanan resep, konseling obat, dan monitoring efek samping','klinis'),
  ((select id from public.professions where code='GKM'), 'GKM-01','Pengawasan kesehatan lingkungan','Inspeksi sanitasi dan pengawasan kualitas lingkungan wilayah kerja','kesehatan_masyarakat'),
  ((select id from public.professions where code='TLM'), 'TLM-01','Pemeriksaan laboratorium klinik dasar','Pemeriksaan hematologi, urinalisis, dan pemeriksaan dasar lainnya','penunjang')
on conflict (profession_id, code) do nothing;

-- 7.8 Pengumuman awal
-- Indeks unik parsial agar seed tahan dijalankan ulang; pengumuman buatan admin
-- (created_by terisi) tidak terpengaruh.
create unique index if not exists uq_announcements_seed_title
  on public.announcements(title) where created_by is null;
insert into public.announcements (title, body, category, is_pinned, created_by) values
  ('Selamat Datang di KREDENS Kukar',
   'KREDENS (Kredensial Tenaga Medis dan Tenaga Kesehatan) Kabupaten Kutai Kartanegara kini berjalan secara digital. Tenaga medis dan tenaga kesehatan di lingkungan Puskesmas dapat mengajukan kredensial dan rekredensial secara daring melalui platform ini.',
   'pengumuman', true, null)
on conflict do nothing;


-- ============================================================================
-- KREDENS KUKAR — Migration 003: PENGAMANAN (SECURITY HARDENING)
-- ----------------------------------------------------------------------------
-- Hasil audit keamanan. Idempotent — aman dijalankan berulang.
-- WAJIB dijalankan pada database yang sudah berjalan (produksi maupun dev),
-- setelah 001 (dan 002 bila dipakai).
--
-- Isi:
--   [S1] KRITIS: handle_new_user tidak lagi memercayai `role` dari metadata
--        pendaftaran (client-controlled). Tanpa ini, siapa pun dapat mendaftar
--        langsung ke Supabase Auth dengan metadata role='superadmin' dan
--        memperoleh akses penuh (bypass seluruh RLS). Role kini selalu 'asesi';
--        role lain hanya ditetapkan oleh Superadmin melalui Edge Function
--        (service_role) atau SQL Editor.
--   [S2] Nomor keputusan (SKK) memakai sequence — sebelumnya random() yang
--        dapat bertabrakan dan gagal pada unique constraint.
--   [S3] Logbook: asesi hanya boleh menyunting logbook berstatus draft/revisi;
--        logbook terverifikasi/dikirim tidak dapat diubah sembarangan.
--        Kepala Puskesmas hanya melihat/memverifikasi logbook unitnya.
--   [S4] Penugasan asesor: konsistensi using/with check — asesor kini benar-
--        benar dapat menonaktifkan (menolak) penugasan miliknya sendiri.
--   [S5] Storage documents: pembacaan oleh operator/asesor/kepala puskesmas
--        dipersempit — hanya dokumen milik pengajuan yang berwenang
--        (sebelumnya: seluruh bucket). Pemilik & superadmin tetap.
--   [S6] Bucket letters hanya dapat diisi operator/superadmin (bukan asesi).
-- ============================================================================

-- ============================================================================
-- [S1] KRITIS — Trigger pengguna baru: role default selalu 'asesi'
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_username text;
  v_full_name text;
  v_facility uuid;
  v_profession uuid;
  v_nik text;
  v_license text;
begin
  v_username := lower(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)));
  v_full_name := coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), v_username);
  v_nik      := nullif(new.raw_user_meta_data->>'nik', '');

  if not (v_username ~ '^[a-z0-9._-]{3,30}$') then
    raise exception 'Username tidak sah (3-30 karakter: huruf kecil, angka, . _ -).';
  end if;
  if v_nik is not null and exists (select 1 from public.profiles where nik = v_nik) then
    raise exception 'NIK sudah terdaftar. Hubungi pengelola bila ini keliru.';
  end if;

  -- Validasi FK dilakukan lebih awal agar pesan jelas (GoTrue menyembunyikan detail)
  v_facility   := (new.raw_user_meta_data->>'facility_id')::uuid;
  v_profession := (new.raw_user_meta_data->>'profession_id')::uuid;

  insert into public.profiles (id, username, full_name, nik, place_of_birth, date_of_birth, gender,
    address, phone, email, profession_id, facility_id, employment_status, education_level)
  values (
    new.id, v_username, v_full_name, v_nik,
    new.raw_user_meta_data->>'place_of_birth',
    (new.raw_user_meta_data->>'date_of_birth')::date,
    (new.raw_user_meta_data->>'gender')::public.gender_enum,
    new.raw_user_meta_data->>'address',
    new.raw_user_meta_data->>'phone',
    new.raw_user_meta_data->>'contact_email',
    v_profession, v_facility,
    new.raw_user_meta_data->>'employment_status',
    new.raw_user_meta_data->>'education_level'
  );

  -- Keamanan: pendaftaran mandiri SELALU ber-role asesi.
  insert into public.user_roles (user_id, role, is_active) values (new.id, 'asesi', true);

  -- STR (berlaku seumur hidup bagi WNI — Permenkes 13/2025 Ps.138) & SIP (5 tahun)
  if nullif(new.raw_user_meta_data->>'str_number','') is not null then
    insert into public.professional_licenses
      (user_id, license_type, license_number, profession_id, issue_date, expiry_date, issuing_authority)
    values (new.id, 'str', trim(new.raw_user_meta_data->>'str_number'), v_profession,
            (new.raw_user_meta_data->>'str_issue_date')::date,
            (new.raw_user_meta_data->>'str_expiry_date')::date,
            'Konsil Tenaga Medis / Konsil Tenaga Kesehatan Indonesia');
  end if;

  if nullif(new.raw_user_meta_data->>'sip_number','') is not null then
    v_license := upper(trim(new.raw_user_meta_data->>'sip_number'));
    insert into public.professional_licenses
      (user_id, license_type, license_number, profession_id, issue_date, expiry_date, issuing_authority)
    values (new.id, 'sip', v_license,
            v_profession,
            (new.raw_user_meta_data->>'sip_issue_date')::date,
            (new.raw_user_meta_data->>'sip_expiry_date')::date,
            coalesce(nullif(new.raw_user_meta_data->>'sip_issuer',''), 'Dinas Kesehatan Kabupaten Kutai Kartanegara'));
  end if;

  perform public.notify(new.id, 'registrasi', 'Registrasi Berhasil',
    'Selamat datang di KREDENS Kukar. Lengkapi profil dan unggah dokumen persyaratan untuk mengajukan kredensial.', '/asesi/profil');

  -- Tenaga kesehatan di unit (profil keanggotaan fasilitas; role_in_facility='tenaga')
  if v_facility is not null then
    insert into public.facility_users (facility_id, user_id, role_in_facility, is_primary)
    values (v_facility, new.id, 'tenaga', true)
    on conflict (facility_id, user_id) do update set is_primary = true;
  end if;

  return new;
exception
  when unique_violation then
    raise exception 'Username sudah digunakan. Silakan pilih username lain.';
end $$;

-- [R4] NIK unik + pemeriksaan ketersediaan username/NIK sebelum signUp (migration 004a)
do $$
begin
  if exists (select 1 from public.profiles where nik is not null group by nik having count(*) > 1) then
    raise notice 'NIK ganda ditemukan pada data lama — index unik NIK dilewati. Lihat: select nik, count(*) from public.profiles where nik is not null group by nik having count(*) > 1;';
  else
    create unique index if not exists uq_profiles_nik on public.profiles(nik) where nik is not null;
  end if;
end $$;

create or replace function public.check_registration_available(p_username text, p_nik text default null)
returns text language plpgsql stable security definer set search_path = public as $$
declare v_un text := lower(trim(coalesce(p_username, '')));
begin
  -- Kembalikan pesan kesalahan (text), atau null bila tersedia. Hanya SELECT
  -- terbatas pada username/NIK; tidak menyimpan data apa pun.
  if v_un !~ '^[a-z0-9._-]{3,30}$' then
    return 'Username harus 3-30 karakter: huruf kecil, angka, titik, garis bawah, atau strip.';
  end if;
  if exists (select 1 from public.profiles where username = v_un) then
    return 'Username sudah digunakan. Silakan pilih username lain.';
  end if;
  if coalesce(p_nik, '') <> '' and exists (select 1 from public.profiles where nik = p_nik) then
    return 'NIK sudah terdaftar. Hubungi pengelola bila ini keliru.';
  end if;
  return null;
end $$;

revoke execute on function public.check_registration_available(text, text) from public;
grant execute on function public.check_registration_available(text, text) to anon, authenticated;

-- ============================================================================
-- [S2] Nomor keputusan deterministik via sequence
-- ============================================================================
create sequence if not exists decision_number_seq start 1;
grant usage on sequence public.decision_number_seq to authenticated, service_role;

create or replace function public.generate_decision_number()
returns trigger language plpgsql as $$
begin
  if new.decision_number is null or new.decision_number = '' then
    new.decision_number := 'SKK-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('decision_number_seq')::text, 5, '0');
  end if;
  return new;
end $$;

-- ============================================================================
-- [S3] Logbook — RLS diperketat
-- ============================================================================
drop policy if exists p_log_select on public.logbooks;
create policy p_log_select on public.logbooks for select to authenticated using (
  user_id = auth.uid()
  or public.is_superadmin()
  or public.has_role(auth.uid(),'operator')
  or (
    public.has_role(auth.uid(),'kepala_puskesmas')
    and exists (
      select 1 from public.profiles lp
      where lp.id = user_id
        and lp.facility_id in (
          select fu.facility_id from public.facility_users fu
          where fu.user_id = auth.uid() and fu.role_in_facility = 'kepala'
        )
    )
  )
);

drop policy if exists p_log_update on public.logbooks;
create policy p_log_update on public.logbooks for update to authenticated using (
  public.is_superadmin()
  or public.has_role(auth.uid(),'operator')
  or (
    public.has_role(auth.uid(),'kepala_puskesmas')
    and exists (
      select 1 from public.profiles lp
      where lp.id = user_id
        and lp.facility_id in (
          select fu.facility_id from public.facility_users fu
          where fu.user_id = auth.uid() and fu.role_in_facility = 'kepala'
        )
    )
  )
  -- pemilik hanya boleh menyunting draf/perbaikan
  or (user_id = auth.uid() and status in ('draft','revisi'))
) with check (
  public.is_superadmin()
  or public.has_role(auth.uid(),'operator')
  or (
    public.has_role(auth.uid(),'kepala_puskesmas')
    and exists (
      select 1 from public.profiles lp
      where lp.id = user_id
        and lp.facility_id in (
          select fu.facility_id from public.facility_users fu
          where fu.user_id = auth.uid() and fu.role_in_facility = 'kepala'
        )
    )
  )
  -- pemilik: simpan draf, kirim (dikirim), atau simpan perbaikan (revisi)
  or (user_id = auth.uid() and status in ('draft','dikirim','revisi'))
);

-- ============================================================================
-- [S4] Penugasan asesor — asesor dapat menolak penugasannya sendiri
--      (menonaktifkan is_active), tanpa dapat mengubah field lain.
-- ============================================================================
drop policy if exists p_aa_write on public.assessor_assignments;
create policy p_aa_write on public.assessor_assignments for all to authenticated using (
  public.has_role(auth.uid(),'operator') or public.is_superadmin()
  or (assessor_id = auth.uid() and is_active = false)
) with check (
  public.has_role(auth.uid(),'operator') or public.is_superadmin()
  or (assessor_id = auth.uid() and is_active = false)
);

-- ============================================================================
-- [S5] Storage documents — pembacaan staf dipersempit per pengajuan
--      (memanfaatkan pemetaan applicant_documents.file_path = path objek).
-- ============================================================================
drop policy if exists "documents read" on storage.objects;
create policy "documents read" on storage.objects for select to authenticated using (
  bucket_id = 'documents' and (
    public.storage_owner_of(name) = auth.uid()
    or public.is_superadmin()
    or exists (
      select 1 from public.applicant_documents ad
      where ad.file_path = name
        and public.can_view_application(ad.application_id)
    )
  )
);

-- ============================================================================
-- [S6] Bucket letters — hanya operator/superadmin yang dapat mengunggah
-- ============================================================================
drop policy if exists "letters insert" on storage.objects;
create policy "letters insert" on storage.objects for insert to authenticated with check (
  bucket_id = 'letters'
  and public.storage_owner_of(name) = auth.uid()
  and (public.has_role(auth.uid(),'operator') or public.has_role(auth.uid(),'superadmin'))
);

-- "documents insert" kini hanya untuk bucket documents (letters dipisah di atas)
drop policy if exists "documents insert" on storage.objects;
create policy "documents insert" on storage.objects for insert to authenticated with check (
  bucket_id = 'documents'
  and public.storage_owner_of(name) = auth.uid()
  and (public.has_role(auth.uid(),'asesi') or public.has_role(auth.uid(),'operator') or public.has_role(auth.uid(),'superadmin'))
);

-- Catatan: policy "documents update" dan "documents delete" yang lama mencakup
-- bucket documents, profile-photos, dan letters — tetap dipertahankan apa adanya
-- (pemilik objek atau superadmin), sehingga tidak ada perubahan perilaku di sana.

-- ============================================================================
-- [S7] KRITIS — Guard status pengajuan:
--   a) Izinkan konteks server tepercaya (SQL Editor / service_role; auth.uid()
--      null) — RLS sudah memblokir semua jalur klien tanpa JWT.
--   b) Izinkan sinkronisasi 'menunggu_persetujuan' -> 'disetujui' oleh PEJABAT
--      PENETAP (kepala puskesmas / operator-dinkes sesuai setting). Tanpa ini,
--      trigger sync_status_on_decision selalu ditolak guard dan alur penetapan
--      kepala puskesmas tidak pernah bisa berhasil.
--   c) Superadmin kini juga diizinkan pada policy UPDATE pengajuan (lihat S8)
--      agar fitur bypass status di dashboard superadmin benar-benar berfungsi.
-- ============================================================================
create or replace function public.guard_application_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_super boolean := public.is_superadmin();
  v_op boolean := public.is_assigned_operator(new.id);
  v_applicant boolean := (new.applicant_id = v_uid);
  v_penetap boolean := false;
  v_penetap_setting text := coalesce(public.get_setting('penetapan_authority','kepala_puskesmas'),'kepala_puskesmas');
begin
  -- Konteks server tepercaya (SQL Editor, service_role): RLS dilewati, guard ikut dilewati.
  if v_uid is null then
    return new;
  end if;

  -- Superadmin: bypass penuh guard (perilaku 001 dipertahankan — dipakai fitur
  -- koreksi administratif di dashboard Superadmin; tetap tercatat audit log).
  if v_super then
    return new;
  end if;

  if TG_OP = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'Pengajuan baru harus berstatus draft.';
    end if;
    return new;
  end if;

  -- Pejabat penetap kewenangan klinis (dipakai untuk transisi persetujuan)
  v_penetap := (
    old.status = 'menunggu_persetujuan' and new.status = 'disetujui'
    and (
      (v_penetap_setting = 'kepala_puskesmas' and new.facility_id is not null and public.is_facility_head_of(new.facility_id))
      or (v_penetap_setting = 'dinkes' and public.has_role(v_uid,'operator'))
    )
  );

  if v_super or v_penetap then
    null; -- lolos pemeriksaan hak dasar; transisi tetap divalidasi di bawah
  else
    if not (v_op or v_applicant) then
      raise exception 'Anda tidak memiliki kewenangan mengubah pengajuan ini.';
    end if;
  end if;

  if v_applicant and not v_op and not v_super then
    -- Asesi hanya boleh menyimpan draft dan mengirim (diajukan), serta mengirim ulang setelah perbaikan
    if not ((old.status = 'draft' and new.status in ('draft','diajukan'))
         or (old.status = 'perlu_perbaikan' and new.status = 'diajukan')) then
      raise exception 'Asesi tidak berwenang mengubah status pengajuan pada tahap ini.';
    end if;
    if old.status = 'perlu_perbaikan' and new.status = 'diajukan' and new.revision_request is not null then
      new.revision_request := null;
    end if;
    return new;
  end if;

  -- Operator / pejabat penetap / superadmin: validasi transisi status
  if new.status <> old.status then
    case old.status
      when 'diajukan' then
        if new.status not in ('menunggu_verifikasi','dalam_pemeriksaan','perlu_perbaikan','ditolak') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      when 'menunggu_verifikasi' then
        if new.status not in ('dalam_pemeriksaan','terverifikasi','perlu_perbaikan','ditolak') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      when 'dalam_pemeriksaan' then
        if new.status not in ('terverifikasi','perlu_perbaikan','ditolak','menunggu_verifikasi') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      when 'perlu_perbaikan' then
        if new.status not in ('menunggu_verifikasi','dalam_pemeriksaan','terverifikasi') then
          raise exception 'Menunggu asesi melengkapi perbaikan sebelum lanjut.';
        end if;
      when 'terverifikasi' then
        if new.status <> 'menunggu_penilaian' then
          raise exception 'Tetapkan penugasan asesor terlebih dahulu, lalu status menunggu penilaian.';
        end if;
        if not exists (select 1 from public.assessor_assignments aa where aa.application_id = new.id and aa.is_active) then
          raise exception 'Belum ada asesor yang ditugaskan untuk pengajuan ini.';
        end if;
      when 'menunggu_penilaian' then
        if new.status not in ('dalam_penilaian','menunggu_verifikasi') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      when 'dalam_penilaian' then
        if new.status not in ('menunggu_rekomendasi','menunggu_penilaian') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      when 'menunggu_rekomendasi' then
        if new.status <> 'menunggu_persetujuan' then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
        if not exists (select 1 from public.assessment_recommendations ar where ar.application_id = new.id and ar.status = 'diajukan') then
          raise exception 'Rekomendasi penilaian belum dikirim oleh asesor.';
        end if;
      when 'menunggu_persetujuan' then
        if new.status not in ('disetujui','ditolak') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
        if new.status = 'disetujui' then
          if not exists (select 1 from public.clinical_authority_decisions d where d.application_id = new.id and d.status = 'diterbitkan') then
            raise exception 'Catat penetapan kewenangan klinis terlebih dahulu sebelum status disetujui.';
          end if;
        else
          if coalesce(new.rejection_reason,'') = '' then
            raise exception 'Penolakan wajib disertai alasan.';
          end if;
        end if;
      when 'disetujui' then
        if new.status <> 'selesai' then
          raise exception 'Terbitkan surat penugasan klinis terlebih dahulu untuk menyelesaikan pengajuan.';
        end if;
        if not exists (select 1 from public.appointment_letters al where al.application_id = new.id) then
          raise exception 'Belum ada surat penugasan yang diterbitkan.';
        end if;
      when 'selesai' then
        if new.status <> 'rekredensial' then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      else
        raise exception 'Status % tidak dapat diubah lebih lanjut.', old.status;
    end case;
  end if;

  -- Penanda waktu tahapan
  if old.status = 'draft' and new.status = 'diajukan' and new.submitted_at is null then
    new.submitted_at := now();
  end if;
  if new.status in ('terverifikasi') and new.verified_at is null then
    new.verified_at := now();
  end if;
  if new.status in ('menunggu_rekomendasi','menunggu_persetujuan') and new.assessed_at is null then
    new.assessed_at := now();
  end if;
  if new.status = 'disetujui' and new.decided_at is null then
    new.decided_at := now();
  end if;
  if new.status = 'selesai' and new.completed_at is null then
    new.completed_at := now();
  end if;
  return new;
end $$;

-- ============================================================================
-- [S8] Superadmin diizinkan memperbarui pengajuan (bypass status di dashboard).
--      Guard trigger di atas tetap memvalidasi transisi; audit log tetap jalan.
-- ============================================================================
drop policy if exists p_app_update on public.credentialing_applications;
create policy p_app_update on public.credentialing_applications for update to authenticated using (
  public.is_assigned_operator(id)
  or public.is_superadmin()
  or (applicant_id = auth.uid() and status in ('draft','perlu_perbaikan'))
) with check (
  public.is_assigned_operator(id)
  or public.is_superadmin()
  or (applicant_id = auth.uid() and status in ('draft','perlu_perbaikan'))
);

-- ============================================================================
-- [S9] Pengumuman publik hanya tampil setelah publish_at terlewati
-- ============================================================================
drop policy if exists p_ann_select on public.announcements;
create policy p_ann_select on public.announcements for select using (
  (is_published and publish_at <= now() and (expires_at is null or expires_at > now()))
  or (auth.uid() is not null and (public.is_superadmin() or public.has_role(auth.uid(),'operator')))
);

-- ============================================================================
-- [S10] Penetapan kewenangan klinis ATOMIK (satu transaksi: keputusan + rincian
--       + sinkronisasi status) dengan validasi wewenang, rekomendasi, duplikat,
--       dan item. Dipanggil frontend via sb.rpc('record_penetapan', {...}).
-- ============================================================================
create or replace function public.record_penetapan(
  p_application_id uuid,
  p_effective_date date default null,
  p_approved_by_name text default null,
  p_approved_by_position text default null,
  p_notes text default null,
  p_items jsonb default '[]'::jsonb
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_app record;
  v_decision uuid;
  v_item jsonb;
  v_expiry date;
  v_years int;
  v_setting text := coalesce(public.get_setting('penetapan_authority','kepala_puskesmas'),'kepala_puskesmas');
begin
  -- Wewenang pemanggil (selaras cad_write / guard)
  if not (
    public.is_superadmin()
    or (v_setting = 'kepala_puskesmas'
        and exists (select 1 from public.credentialing_applications ca
                    where ca.id = p_application_id and ca.facility_id is not null
                      and public.is_facility_head_of(ca.facility_id)))
    or (v_setting = 'dinkes' and public.has_role(auth.uid(),'operator'))
  ) then
    raise exception 'Anda tidak berwenang melakukan penetapan kewenangan klinis.';
  end if;

  select * into v_app from public.credentialing_applications where id = p_application_id;
  if not found then
    raise exception 'Pengajuan tidak ditemukan.';
  end if;
  if v_app.status <> 'menunggu_persetujuan' then
    raise exception 'Penetapan hanya dapat dilakukan pada pengajuan berstatus "Menunggu Persetujuan". Status saat ini: %.', v_app.status;
  end if;

  -- Rekomendasi asesor wajib sudah dikirim
  if not exists (select 1 from public.assessment_recommendations ar
                 where ar.application_id = p_application_id and ar.status = 'diajukan') then
    raise exception 'Rekomendasi penilaian belum dikirim oleh asesor.';
  end if;

  -- Anti duplikat penetapan
  if exists (select 1 from public.clinical_authority_decisions d
             where d.application_id = p_application_id
               and d.decision_type = 'penetapan' and d.status = 'diterbitkan') then
    raise exception 'Penetapan kewenangan klinis untuk pengajuan ini sudah pernah dicatat.';
  end if;

  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'Pilih minimal satu item kewenangan klinis.';
  end if;

  v_years := coalesce(nullif(public.get_setting('authority_validity_years','5'),'')::int, 5);
  v_expiry := (coalesce(p_effective_date, current_date) + (v_years || ' years')::interval)::date;

  insert into public.clinical_authority_decisions
    (application_id, decision_type, decision_date, effective_date, expiry_date,
     decided_by, approved_by_name, approved_by_position, status, notes)
  values
    (p_application_id, 'penetapan', current_date, coalesce(p_effective_date, current_date), v_expiry,
     auth.uid(), p_approved_by_name, p_approved_by_position, 'diterbitkan', p_notes)
  returning id into v_decision;

  for v_item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    insert into public.clinical_authority_details
      (decision_id, application_id, user_id, authority_item_id, scope_description,
       status, start_date, end_date)
    values
      (v_decision, p_application_id, v_app.applicant_id,
       (v_item->>'item_id')::uuid, v_item->>'scope_description',
       'aktif', coalesce(p_effective_date, current_date), v_expiry);
  end loop;

  return v_decision;
end $$;

grant execute on function public.record_penetapan(uuid, date, text, text, text, jsonb) to authenticated;
revoke execute on function public.record_penetapan(uuid, date, text, text, text, jsonb) from anon;

-- Index unik anti-duplikat penetapan aktif (dibuat hanya bila data lama bersih)
do $$
begin
  if not exists (select 1 from pg_indexes where indexname = 'uq_decision_active_per_app') then
    if not exists (
      select 1 from public.clinical_authority_decisions
      where decision_type = 'penetapan' and status = 'diterbitkan'
      group by application_id having count(*) > 1
      limit 1
    ) then
      create unique index uq_decision_active_per_app
        on public.clinical_authority_decisions(application_id)
        where decision_type = 'penetapan' and status = 'diterbitkan';
    else
      raise notice 'Duplikat penetapan aktif ditemukan pada data lama — index unik dilewati. Bersihkan data lalu jalankan ulang migrasi ini.';
    end if;
  end if;
end $$;

-- ============================================================================
-- [S11] Kolom catatan pencabutan surat penugasan (alasan revocation sebelumnya
--       hilang begitu prompt ditutup — tidak ada jejak audit).
-- ============================================================================
alter table public.appointment_letters add column if not exists revocation_note text;

-- ============================================================================
-- [S12] Copy notifikasi diperbaiki: surat saat ini dilihat & dicetak dari
--       aplikasi (belum ada file di bucket letters).
-- ============================================================================
create or replace function public.notify_decision_letter()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_app record;
begin
  if TG_OP = 'INSERT' then
    select application_number, applicant_id into v_app from public.credentialing_applications where id = new.application_id;
    if TG_TABLE_NAME = 'clinical_authority_decisions' then
      perform public.notify(v_app.applicant_id, 'penetapan', 'Kewenangan Klinis Ditambahkan',
        'Rincian kewenangan klinis untuk pengajuan Anda telah ditetapkan.', '/asesi/kewenangan-klinis');
    else
      perform public.notify(v_app.applicant_id, 'surat', 'Surat Penugasan Klinis Diterbitkan',
        'Surat penugasan klinis telah diterbitkan. Buka menu Surat Penugasan untuk melihat dan mencetak.', '/asesi/surat-penugasan');
    end if;
  end if;
  return coalesce(new, old);
end $$;



-- =====================================================================
-- 009 PERFORMANCE OPTIMIZATION (terintegrasi — installer lengkap)
-- Identik dengan supabase/migrations/009_performance_optimization.sql.
-- Index pola query aktual, policy SELECT dengan initplan caching,
-- RPC agregasi dashboard. Idempotent.
-- =====================================================================

-- =====================================================================
-- [P1] INDEX — ditambahkan berdasarkan pola query yang benar-benar
--      dipakai aplikasi (bukan massal). IF NOT EXISTS = idempotent.
-- =====================================================================

-- 1) Penugasan asesor: dashboard/list/nilai asesor selalu memfilter
--    assessor_assignments.eq("assessor_id", user.id).eq("is_active", true);
--    policy RLS juga melakukan EXISTS per baris pada kolom yang sama.
--    Index parsial kecil (hanya baris aktif) — hemat ruang, cepat.
create index if not exists idx_aa_assessor_active
  on public.assessor_assignments(assessor_id) where is_active;

-- 2) Penugasan operator: pola setara pada operator_assignments.
create index if not exists idx_oa_operator_active
  on public.operator_assignments(operator_id) where is_active;

-- 3) facility_users by user_id: fetchMyFacility(), user_facility_ids(),
--    dan policy kepala-puskesmas memfilter .eq("user_id", uid) —
--    unique(facility_id, user_id) tidak membantu arah ini.
create index if not exists idx_facility_users_user
  on public.facility_users(user_id);

-- 4) profiles per fasilitas: dashboard & halaman tenaga kepala-puskesmas
--    memfilter .eq("facility_id", fid).
create index if not exists idx_profiles_facility
  on public.profiles(facility_id);

-- 5) Notifikasi: seluruh pembacaan memakai
--    .eq("user_id", ...).order("created_at", desc).limit(n) —
--    index lama (user_id, is_read) tidak menopang urutan created_at.
create index if not exists idx_notifications_user_created
  on public.notifications(user_id, created_at desc);

-- 6) Pengajuan per fasilitas + urutan updated_at (dashboard & daftar
--    kepala-puskesmas; ReportsView).
create index if not exists idx_applications_facility_updated
  on public.credentialing_applications(facility_id, updated_at desc);

-- 7) Pengajuan per pemohon + urutan updated_at (dashboard/daftar asesi).
create index if not exists idx_applications_applicant_updated
  on public.credentialing_applications(applicant_id, updated_at desc);

-- 8) Logbook unit: preview & halaman logbook kepala-puskesmas memakai
--    .in("user_id", ids).order("activity_date", desc).limit(6).
create index if not exists idx_logbooks_user_date
  on public.logbooks(user_id, activity_date desc);

-- 9) Penilaian asesor: halaman nilai/riwayat & detail operator memfilter
--    assessor_evaluations by assignment_id / application_id / assessor_id;
--    assessment_details selalu diambil by evaluation_id;
--    assessment_recommendations by application_id.
create index if not exists idx_ae_assignment
  on public.assessor_evaluations(assignment_id);
create index if not exists idx_ae_application
  on public.assessor_evaluations(application_id);
create index if not exists idx_ae_assessor
  on public.assessor_evaluations(assessor_id);
create index if not exists idx_ad_evaluation
  on public.assessment_details(evaluation_id);
create index if not exists idx_arec_application
  on public.assessment_recommendations(application_id);

-- =====================================================================
-- [P2] can_view_application — semantik IDENTIK dengan versi lama:
--      superadmin ATAU pemohon ATAU operator ditugaskan ATAU asesor
--      ditugaskan ATAU kepala fasilitas pemohon.
--      Ditulis sebagai language SQL (lebih murah dari PL/pgSQL per baris)
--      dan auth.uid() di-cache via scalar subquery.
--      Tetap SECURITY DEFINER (mengakses tabel ber-RLS dari dalam policy).
-- =====================================================================
create or replace function public.can_view_application(app uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (
    (select public.is_superadmin())
    or exists (
      select 1 from public.credentialing_applications ca
      where ca.id = app and ca.applicant_id = (select auth.uid())
    )
    or exists (
      select 1 from public.operator_assignments oa
      where oa.application_id = app and oa.operator_id = (select auth.uid()) and oa.is_active
    )
    or exists (
      select 1 from public.assessor_assignments aa
      where aa.application_id = app and aa.assessor_id = (select auth.uid()) and aa.is_active
    )
    or exists (
      select 1 from public.facility_users fu
      join public.credentialing_applications ca2 on ca2.id = app
      where fu.user_id = (select auth.uid())
        and fu.facility_id = ca2.facility_id
        and fu.role_in_facility = 'kepala'
    )
  );
$$;

-- =====================================================================
-- [P3] POLICY SELECT dengan initplan caching.
--      Semantik keamanan TIDAK BERUBAH — hanya pola evaluasi yang
--      dioptimalkan. (select ...) yang tidak berkorelasi dengan baris
--      dievaluasi satu kali per statement oleh Postgres, bukan per baris.
-- =====================================================================

-- credentialing_applications: dulu memanggil fungsi PL/pgSQL per baris
-- (5-6 subquery per baris, termasuk SELECT ulang tabel yang sama).
-- PENTING: kolom tabel luar dikualifikasi penuh (credentialing_applications.*)
-- agar tidak ambigu dengan kolom tabel di dalam EXISTS.
drop policy if exists p_app_select on public.credentialing_applications;
create policy p_app_select on public.credentialing_applications for select to authenticated using (
  credentialing_applications.applicant_id = (select auth.uid())
  or (select public.is_superadmin())
  or exists (
    select 1 from public.operator_assignments oa
    where oa.application_id = credentialing_applications.id
      and oa.operator_id = (select auth.uid()) and oa.is_active
  )
  or exists (
    select 1 from public.assessor_assignments aa
    where aa.application_id = credentialing_applications.id
      and aa.assessor_id = (select auth.uid()) and aa.is_active
  )
  or exists (
    select 1 from public.facility_users fu
    where fu.user_id = (select auth.uid())
      and fu.facility_id = credentialing_applications.facility_id
      and fu.role_in_facility = 'kepala'
  )
);

-- profiles: dulu has_role() dijalankan 3x + is_superadmin() per BARIS.
drop policy if exists p_profiles_select on public.profiles;
create policy p_profiles_select on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or (select public.is_superadmin())
  or (select public.has_role(auth.uid(), 'operator'))
  or (select public.has_role(auth.uid(), 'asesor'))
  or (select public.has_role(auth.uid(), 'kepala_puskesmas'))
);

-- facility_users: pola sama dengan profiles.
drop policy if exists p_fu_select on public.facility_users;
create policy p_fu_select on public.facility_users for select to authenticated using (
  user_id = (select auth.uid())
  or (select public.is_superadmin())
  or (select public.has_role(auth.uid(), 'operator'))
  or (select public.has_role(auth.uid(), 'kepala_puskesmas'))
  or (select public.has_role(auth.uid(), 'asesor'))
);

-- operator_assignments / assessor_assignments SELECT: has_role() per baris
-- diganti initplan; can_view_application kini SQL-function ringkas.
drop policy if exists p_oa_select on public.operator_assignments;
create policy p_oa_select on public.operator_assignments for select to authenticated using (
  public.can_view_application(application_id)
  or (select public.has_role(auth.uid(), 'operator'))
  or operator_id = (select auth.uid())
);
drop policy if exists p_aa_select on public.assessor_assignments;
create policy p_aa_select on public.assessor_assignments for select to authenticated using (
  public.can_view_application(application_id)
  or assessor_id = (select auth.uid())
);

-- CATATAN PENTING: Postgres menggabungkan clause USING policy "FOR ALL"
-- ke dalam filter SELECT, sehingga has_role()/is_superadmin() per baris
-- pada policy write ikut memperlambat SELECT. Keduanya dioptimalkan dengan
-- initplan caching — semantik keamanan tetap sama persis.
drop policy if exists p_oa_write on public.operator_assignments;
create policy p_oa_write on public.operator_assignments for all to authenticated using (
  (select public.has_role(auth.uid(), 'operator'))
  or (select public.is_superadmin())
) with check (
  (select public.has_role(auth.uid(), 'operator'))
  or (select public.is_superadmin())
);
drop policy if exists p_aa_write on public.assessor_assignments;
create policy p_aa_write on public.assessor_assignments for all to authenticated using (
  (select public.has_role(auth.uid(), 'operator'))
  or (select public.is_superadmin())
  or (assessor_id = (select auth.uid()) and is_active = false)
) with check (
  (select public.has_role(auth.uid(), 'operator'))
  or (select public.is_superadmin())
);

-- =====================================================================
-- [P4] RPC AGREGASI DASHBOARD — SECURITY INVOKER (bukan definer):
--      seluruh agregat TETAP mengikuti RLS pemanggil, jadi operator
--      hanya menghitung pengajuan yang boleh dilihat, superadmin semua.
--      Satu request HTTP kecil menggantikan unduhan ratusan/ribuan baris.
-- =====================================================================

-- Distribusi jumlah pengajuan per status (JSON: {"diajukan": 3, ...}).
create or replace function public.app_status_counts()
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
  from (
    select status, count(*)::int as n
    from public.credentialing_applications
    group by status
  ) s;
$$;

-- Ringkasan dashboard superadmin: total, distribusi status, 10 fasilitas
-- teratas, distribusi profesi — semua dihitung database-side.
create or replace function public.superadmin_overview()
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'status_counts', (
      select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
      from (select status, count(*)::int as n from public.credentialing_applications group by status) s
    ),
    'profiles_total', (select count(*)::int from public.profiles),
    'facilities_total', (select count(*)::int from public.facilities where is_active),
    'facility_top', (
      select coalesce(jsonb_agg(x order by x.value desc), '[]'::jsonb)
      from (
        select f.name as name, count(*)::int as value
        from public.credentialing_applications a
        join public.facilities f on f.id = a.facility_id
        group by f.name
        order by value desc
        limit 10
      ) x
    ),
    'profession_counts', (
      select coalesce(jsonb_agg(x order by x.value desc), '[]'::jsonb)
      from (
        select p.name as name, count(*)::int as value
        from public.credentialing_applications a
        join public.professions p on p.id = a.profession_id
        group by p.name
        order by value desc
      ) x
    )
  );
$$;

-- Hak eksekusi: hanya pengguna terautentikasi (RLS tetap berlaku di dalamnya).
grant execute on function public.app_status_counts() to authenticated;
grant execute on function public.superadmin_overview() to authenticated;
revoke execute on function public.app_status_counts() from anon;
revoke execute on function public.superadmin_overview() from anon;

-- =====================================================================
-- [P5] Segarkan statistik planner agar index baru langsung terpakai.
-- =====================================================================
analyze public.credentialing_applications;
analyze public.operator_assignments;
analyze public.assessor_assignments;
analyze public.facility_users;
analyze public.profiles;
analyze public.notifications;
analyze public.logbooks;
analyze public.assessor_evaluations;
analyze public.assessment_details;
analyze public.assessment_recommendations;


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


-- =====================================================================
-- KREDENS Kukar — 012 TIM 3 ASESOR PER ASESI
-- =====================================================================
-- Revisi konsep penanganan:
--   LAMA : 1 Asesi ditangani 3 Operator (operator_assignments).
--   BARU : 1 Asesi dinilai oleh TEPAT 3 ASESOR (assessor_assignments);
--          Operator Dinkes & Superadmin menjadi PENGELOLA PENUGASAN.
--
-- Prinsip:
--   • Tidak ada tabel/kolom lama dihapus — operator_assignments tetap utuh
--     sebagai riwayat historis dan masih berlaku untuk pengajuan lama.
--   • assessor_assignments = tabel penugasan resmi (memuat ID penugasan,
--     UUID asesi via application_id, UUID asesor, status is_active,
--     tanggal penugasan assigned_at, penetap assigned_by, riwayat baris
--     is_active=false) — dilengkapi guard tepat-3 & anti ganda.
--   • Operator Dinkes menjadi pengelola administratif: melihat seluruh
--     pengajuan dan memproses status (sebelumnya hanya yang ditugaskan).
--   • Independensi penilaian tetap: guard_evaluation_edit (sudah ada)
--     memastikan asesor hanya mengubah penilaian miliknya sendiri.
--   Idempotent; tidak mengubah data.
-- =====================================================================

-- ---------------------------------------------------------------------
-- [T0] Selaraskan skema (migration 005 terintegrasi di installer):
--      kolom updated_at user_roles wajib ada utk trigger touch_updated_at.
-- ---------------------------------------------------------------------
alter table public.user_roles add column if not exists updated_at timestamptz not null default now();

-- ---------------------------------------------------------------------
-- [T1] Guard: maksimal 3 asesor aktif per pengajuan (anti penugasan ganda
--      sudah dijamin unique(application_id, assessor_id)).
-- ---------------------------------------------------------------------
create or replace function public.guard_assessor_team_size()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_count int; v_max int := 3;
begin
  if new.is_active then
    select count(*) into v_count from public.assessor_assignments
      where application_id = new.application_id and is_active and id <> new.id;
    if v_count + 1 > v_max then
      raise exception 'Tim asesor untuk pengajuan ini sudah lengkap (maksimal % asesor).', v_max;
    end if;
    -- Asesor harus ber-role asesor aktif
    if not exists (
      select 1 from public.user_roles r
      where r.user_id = new.assessor_id and r.role = 'asesor' and r.is_active
    ) then
      raise exception 'Penugasan hanya dapat diberikan kepada akun ber-role Asesor aktif.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_as_team on public.assessor_assignments;
create trigger trg_guard_as_team before insert or update on public.assessor_assignments
  for each row execute function public.guard_assessor_team_size();

-- ---------------------------------------------------------------------
-- [T2] Operator Dinkes = pengelola administratif:
--      melihat SELURUH pengajuan (sebelumnya hanya yang ditugaskan).
--      Kewenangan penugasan tim asesor sudah benar pada p_aa_write
--      (operator / superadmin). Riwayat operator_assignments tetap
--      berlaku untuk pengajuan lama.
-- ---------------------------------------------------------------------
create or replace function public.can_view_application(app uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (
    (select public.is_superadmin())
    -- Operator Dinkes: pengelola penugasan & pemantauan seluruh pengajuan
    or exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'operator' and r.is_active
    )
    or exists (
      select 1 from public.credentialing_applications ca
      where ca.id = app and ca.applicant_id = (select auth.uid())
    )
    or exists (
      select 1 from public.operator_assignments oa
      where oa.application_id = app and oa.operator_id = (select auth.uid()) and oa.is_active
    )
    or exists (
      select 1 from public.assessor_assignments aa
      where aa.application_id = app and aa.assessor_id = (select auth.uid()) and aa.is_active
    )
    or exists (
      select 1 from public.facility_users fu
      join public.credentialing_applications ca2 on ca2.id = app
      where fu.user_id = (select auth.uid())
        and fu.facility_id = ca2.facility_id
        and fu.role_in_facility = 'kepala'
    )
  );
$$;

-- Policy update pengajuan: Operator Dinkes memproses status administratif
-- (menunggu verifikasi / terverifikasi / perlu perbaikan / dst.) tanpa harus
-- menjadi "operator penangan" per pengajuan — konsep tim 3 operator dipindah
-- ke 3 asesor. Kewenangan SUPERADMIN & PEMOHON tidak berubah.
drop policy if exists p_app_update on public.credentialing_applications;
create policy p_app_update on public.credentialing_applications for update to authenticated using (
  public.is_assigned_operator(id)
  or (select public.has_role(auth.uid(), 'operator'))
  or public.is_superadmin()
  or (applicant_id = (select auth.uid()) and status in ('draft','perlu_perbaikan'))
) with check (
  public.is_assigned_operator(id)
  or (select public.has_role(auth.uid(), 'operator'))
  or public.is_superadmin()
  or (applicant_id = (select auth.uid()) and status in ('draft','perlu_perbaikan','diajukan'))
);

-- ---------------------------------------------------------------------
-- [T3] Agregat status penugasan tim asesor per pengajuan (1 request kecil,
--      SECURITY INVOKER — mengikuti RLS pemanggil).
-- ---------------------------------------------------------------------
create or replace function public.assessor_team_counts()
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(jsonb_object_agg(application_id, n), '{}'::jsonb)
  from (
    select application_id, count(*)::int as n
    from public.assessor_assignments
    where is_active
    group by application_id
  ) s;
$$;

grant execute on function public.assessor_team_counts() to authenticated;
revoke execute on function public.assessor_team_counts() from anon;

analyze public.assessor_assignments;
