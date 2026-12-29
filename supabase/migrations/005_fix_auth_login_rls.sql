-- ============================================================================
-- KREDENS KUKAR — Migration 005: PERBAIKAN LOGIN, ROLE, TRIGGER & RLS
-- ----------------------------------------------------------------------------
-- TUJUAN
--   Memperbaiki gangguan: "Login berhasil namun akun belum memiliki peran
--   aktif" + HTTP 403 pada konsol browser setelah login Superadmin.
--
-- AKAR MASALAH YANG DIPERBAIKI (hasil audit):
--   [F1] Tabel `user_roles` TIDAK punya kolom `updated_at`, padahal trigger
--        `trg_touch_user_roles` (touch_updated_at) menulis kolom tersebut.
--        Akibatnya SETIAP UPDATE pada user_roles gagal — termasuk:
--        - blok "angkat pengguna menjadi superadmin" (UPDATE role)
--        - `buat_superadmin.sql` dijalankan ulang (on conflict do update)
--        - perubahan role oleh Superadmin melalui aplikasi/Edge Function.
--        → role 'superadmin' bisa tidak pernah tersimpan → aplikasi menampilkan
--          "belum memiliki peran aktif".
--   [F2] `touch_updated_at()` kini defensif: hanya menulis `updated_at` bila
--        kolom benar-benar ada pada tabel terkait (tidak pernah error lagi).
--   [F3] GRANT standar Supabase dipulihkan (schema public, tabel, sequence,
--        fungsi) untuk anon/authenticated/service_role. Damage berupa REVOKE
--        saat eksperimen SQL manual — penyebab klasik HTTP 403
--        (permission denied) pada SELECT profiles/user_roles — dihilangkan.
--   [F4] RLS + policy pada tabel inti autentikasi (profiles, user_roles,
--        facility_users) dibuat ulang idempotent, sama semantiknya dengan
--        migration 001/003. RLS tetap AKTIF (tidak dimatikan).
--   [F5] `handle_new_user` (versi terakhir 004a, role selalu 'asesi') dipulihkan
--        beserta trigger on_auth_user_created — mencegah profil/role gagal
--        terbentuk saat registrasi akun baru.
--   [F6] `app_user_role()` kini menentukan role efektif dengan PRIORITAS
--        (superadmin > operator > kepala_puskesmas > asesor > asesi), bukan
--        sekadar urutan created_at — mencegah salah arahkan dashboard bila
--        satu akun memiliki lebih dari satu role aktif.
--   [F7] PERBAIKAN DATA AKUN SUPERADMIN (idempotent): melengkapi profiles,
--        auth.identities, dan role 'superadmin' aktif bila ada yang hilang,
--        tanpa menyentuh data pengguna lain.
--
-- KEAMANAN
--   - Tidak ada RLS yang dimatikan; tidak ada anon yang mendapat hak tulis.
--   - Tidak ada data pengguna yang dihapus atau ditimpa.
--   - Idempotent: aman dijalankan berulang di Supabase SQL Editor.
--
-- CARA PAKAI
--   1) Ubah nilai p_username / p_password di blok [F7] bila perlu
--      (default: username `superadmin`).
--   2) Paste seluruh file ke Supabase SQL Editor → Run.
--   3) Jalankan juga supabase/migrations/006_diagnose_auth.sql untuk verifikasi.
-- ============================================================================

-- ============================================================================
-- [F1] Kolom updated_at pada user_roles (sumber trigger gagal)
-- ============================================================================
alter table public.user_roles
  add column if not exists updated_at timestamptz not null default now();

-- ============================================================================
-- [F2] touch_updated_at defensif — tidak pernah error pada tabel tanpa kolom
-- ============================================================================
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  -- Tulis hanya bila tabel terkait benar-benar memiliki kolom updated_at.
  if to_jsonb(new) ? 'updated_at' then
    new.updated_at := now();
  end if;
  return new;
end $$;

-- Pastikan trigger timestamp terpasang pada seluruh tabel yang dirancang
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
-- [F3] Pulihkan GRANT standar Supabase (menyembuhkan 403 permission denied)
-- ----------------------------------------------------------------------------
-- RLS tetap menjadi tembok utama; grant di bawah hanya memastikan request
-- klien tidak gagal karena kehilangan privilege (SQLSTATE 42501).
-- ============================================================================
grant usage on schema public to anon, authenticated, service_role;

-- anon: hanya SELECT (RLS membatasi baris; tidak ada hak tulis untuk anon)
grant select on all tables in schema public to anon;

-- authenticated & service_role: hak penuh di level tabel (RLS memfilter baris)
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Fungsi: authenticated/service_role boleh memanggil semua fungsi public.
-- anon hanya untuk fungsi baca publik yang memang dirancang untuk anon.
grant execute on all functions in schema public to authenticated, service_role;
revoke execute on all functions in schema public from anon;
grant execute on function
  public.app_user_role(uuid), public.has_role(uuid, public.user_role_enum), public.is_superadmin(),
  public.user_facility_ids(uuid), public.is_facility_head_of(uuid), public.can_view_application(uuid),
  public.is_assigned_operator(uuid), public.is_assigned_assessor(uuid), public.is_applicant(uuid),
  public.get_setting(text, text), public.status_label(public.application_status_enum)
to anon;
do $$ begin
  grant execute on function public.check_registration_available(text, text) to anon;
exception when undefined_function then null; end $$;

-- ============================================================================
-- [F4] RLS tetap AKTIF + policy tabel inti autentikasi dibuat ulang
-- ============================================================================
alter table public.profiles      enable row level security;
alter table public.user_roles    enable row level security;
alter table public.facility_users enable row level security;
alter table public.audit_logs    enable row level security;
alter table public.notifications enable row level security;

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
create policy p_roles_write on public.user_roles for all to authenticated
  using (public.is_superadmin()) with check (public.is_superadmin());

-- FACILITY USERS
drop policy if exists p_fu_select on public.facility_users;
create policy p_fu_select on public.facility_users for select to authenticated using (
  user_id = auth.uid() or public.is_superadmin() or public.has_role(auth.uid(),'operator')
  or public.has_role(auth.uid(),'kepala_puskesmas') or public.has_role(auth.uid(),'asesor')
);
drop policy if exists p_fu_write on public.facility_users;
create policy p_fu_write on public.facility_users for all to authenticated
  using (public.is_superadmin()) with check (public.is_superadmin());

-- ============================================================================
-- [F5] handle_new_user versi terakhir (004a) — profil & role selalu terbentuk,
--      role pendaftaran mandiri SELALU 'asesi' (tidak percaya metadata klien)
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
    values (new.id, 'sip', v_license, v_profession,
            (new.raw_user_meta_data->>'sip_issue_date')::date,
            (new.raw_user_meta_data->>'sip_expiry_date')::date,
            coalesce(nullif(new.raw_user_meta_data->>'sip_issuer',''), 'Dinas Kesehatan Kabupaten Kutai Kartanegara'));
  end if;

  perform public.notify(new.id, 'registrasi', 'Registrasi Berhasil',
    'Selamat datang di KREDENS Kukar. Lengkapi profil dan unggah dokumen persyaratan untuk mengajukan kredensial.', '/asesi/profil');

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

-- ============================================================================
-- [F6] app_user_role dengan prioritas role efektif
--      (server-side memakai has_role/is_superadmin — tidak terpengaruh; fungsi
--       ini hanya pembantu pembacaan role efektif tertinggi)
-- ============================================================================
create or replace function public.app_user_role(uid uuid)
returns public.user_role_enum language sql stable security definer set search_path = public as $$
  select role from public.user_roles
  where user_id = uid and is_active
  order by case role
            when 'superadmin'      then 1
            when 'operator'        then 2
            when 'kepala_puskesmas' then 3
            when 'asesor'          then 4
            else 5
          end, created_at
  limit 1;
$$;

-- ============================================================================
-- [F7] PERBAIKAN AKUN SUPERADMIN (idempotent, tanpa menyentuh pengguna lain)
-- ----------------------------------------------------------------------------
-- Mengisi ulang komponen yang hilang akibat kegagalan SQL sebelumnya:
--   - baris auth.identities (diperlukan GoTrue untuk login email+password)
--   - baris profiles (dibuat dari metadata auth bila tidak ada)
--   - role 'superadmin' aktif (insert bila belum ada / aktifkan bila nonaktif)
-- AKUN AUTH TIDAK DIHAPUS dan password TIDAK diubah oleh migrasi ini.
-- ============================================================================
do $$
declare
  p_username  text := 'superadmin';                       -- ubah bila berbeda
  p_full_name text := 'Administrator KREDENS Kukar';
  v_email     text := lower(trim(p_username)) || '@users.kredenskukar.id';
  v_id        uuid;
  v_profile   uuid;
  v_facility  uuid;
  v_existing  record;
begin
  select id, email_confirmed_at, banned_until into v_existing
  from auth.users where lower(email) = v_email limit 1;

  if v_existing.id is null then
    raise notice '[F7] Akun auth "%" TIDAK ADA di auth.users. Jalankan supabase/buat_superadmin.sql terlebih dahulu untuk membuat akun+password, lalu jalankan ulang migrasi ini.', v_email;
    return;
  end if;
  v_id := v_existing.id;

  if v_existing.banned_until is not null and v_existing.banned_until > now() then
    raise notice '[F7] PERINGATAN: akun dalam status diblokir (banned_until=%). Buka Authentication > Users untuk membuka blokir.', v_existing.banned_until;
  end if;

  -- 1) Lengkapi identity email (wajib untuk signInWithPassword)
  insert into auth.identities (provider_id, user_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (v_id::text, v_id, 'email',
          jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true, 'phone_verified', false),
          now(), now(), now())
  on conflict (provider_id, provider) do nothing;

  -- 2) Lengkapi profil bila belum ada (tidak menimpa data yang sudah ada,
  --    tidak menyentuh profil milik pengguna lain)
  select id into v_profile from public.profiles where id = v_id;
  if v_profile is null then
    select id into v_facility from public.facilities where code = 'DINKES' limit 1;
    if exists (select 1 from public.profiles where username = lower(trim(p_username)) and id <> v_id) then
      raise notice '[F7] Username "%" sudah dipakai profil pengguna lain — profil akun ini tidak dibuat otomatis. Sesuaikan username secara manual lalu jalankan ulang migrasi ini.', p_username;
    else
      insert into public.profiles (id, username, full_name, phone, email, facility_id, status)
      values (
        v_id,
        lower(trim(p_username)),
        coalesce(nullif((select u.raw_user_meta_data->>'full_name' from auth.users u where u.id = v_id), ''), p_full_name),
        null, null, v_facility, 'aktif'
      );
      raise notice '[F7] Profil baru dibuat untuk akun % (dari metadata auth).', p_username;
    end if;
  end if;

  -- 3) Role superadmin aktif (insert bila belum ada / aktifkan bila nonaktif)
  insert into public.user_roles (user_id, role, is_active)
  values (v_id, 'superadmin', true)
  on conflict (user_id, role) do update set is_active = true;

  -- 4) Jejak audit perbaikan
  insert into public.audit_logs (user_id, user_label, action, entity_type, entity_id, changes)
  values (v_id, coalesce((select full_name from public.profiles where id = v_id), p_full_name),
          'UPDATE:auth_repair_005', 'user_roles', v_id::text,
          jsonb_build_object('username', p_username, 'role', 'superadmin', 'source', 'migration_005'));

  raise notice '[F7] SELESAI — akun % siap login sebagai superadmin (profile & role diverifikasi/dilengkapi).', p_username;
end $$;

-- ============================================================================
-- [F8] VERIFIKASI AKHIR — harus mengembalikan 1 baris role = superadmin aktif
-- ============================================================================
select p.username, p.full_name, p.status as status_profil, r.role, r.is_active,
       u.email, u.email_confirmed_at is not null as email_terkonfirmasi, u.banned_until
from public.profiles p
join public.user_roles r on r.user_id = p.id and r.role = 'superadmin' and r.is_active
join auth.users u on u.id = p.id
where p.username = 'superadmin';
