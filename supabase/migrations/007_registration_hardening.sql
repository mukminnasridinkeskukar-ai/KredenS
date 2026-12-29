-- ============================================================================
-- KREDENS KUKAR — Migration 007: PENGUATAN REGISTRASI & AUDIT PROFIL
-- ----------------------------------------------------------------------------
-- TUJUAN (Prioritas 1 — registrasi mandiri):
--   [R1] `handle_new_user` TAHAN DATA KOSONG: seluruh cast metadata (uuid, date,
--        enum gender) kini lewat nullif(...) — string kosong dari klien tidak
--        lagi membuat trigger error (penyebab klasik 500 "Database error saving
--        new user" saat registrasi).
--   [R2] Pesan duplikasi DIPERJELAS: unique_violation kini dibedakan berdasarkan
--        constraint — NIK ganda, username ganda, atau email ganda (sebelumnya
--        semua dilaporkan "Username sudah digunakan" yang menyesatkan).
--   [R3] Tabel `profiles` MASUK AUDIT TRIGGER: setiap perubahan profil (termasuk
--        edit oleh Superadmin dan pengubahan status akun) tercatat otomatis di
--        audit_logs — sebelumnya profiles satu-satunya tabel inti tanpa jejak.
--
-- AMAN & IDEMPOTENT:
--   - CREATE OR REPLACE + drop/create trigger saja; tidak mengubah data.
--   - Role pendaftaran mandiri TETAP SELALU 'asesi' (tidak percaya metadata).
--   - Jalankan di Supabase SQL Editor; aman dijalankan berulang.
-- ============================================================================

-- ============================================================================
-- [R1]+[R2] handle_new_user versi 007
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
  v_constraint text;
begin
  v_username := lower(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)));
  v_full_name := coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), v_username);
  -- nullif: string kosong dari klien menjadi NULL, bukan error cast
  v_nik      := nullif(new.raw_user_meta_data->>'nik', '');

  if not (v_username ~ '^[a-z0-9._-]{3,30}$') then
    raise exception 'Username tidak sah (3-30 karakter: huruf kecil, angka, . _ -).';
  end if;
  if v_nik is not null and exists (select 1 from public.profiles where nik = v_nik) then
    raise exception 'NIK sudah terdaftar. Hubungi pengelola bila ini keliru.';
  end if;

  -- Cast FK tahan string kosong
  v_facility   := nullif(new.raw_user_meta_data->>'facility_id', '')::uuid;
  v_profession := nullif(new.raw_user_meta_data->>'profession_id', '')::uuid;

  insert into public.profiles (id, username, full_name, nik, place_of_birth, date_of_birth, gender,
    address, phone, email, profession_id, facility_id, employment_status, education_level)
  values (
    new.id, v_username, v_full_name, v_nik,
    nullif(new.raw_user_meta_data->>'place_of_birth', ''),
    nullif(new.raw_user_meta_data->>'date_of_birth', '')::date,
    nullif(new.raw_user_meta_data->>'gender', '')::public.gender_enum,
    nullif(new.raw_user_meta_data->>'address', ''),
    nullif(new.raw_user_meta_data->>'phone', ''),
    nullif(new.raw_user_meta_data->>'contact_email', ''),
    v_profession, v_facility,
    nullif(new.raw_user_meta_data->>'employment_status', ''),
    nullif(new.raw_user_meta_data->>'education_level', '')
  );

  -- Keamanan: pendaftaran mandiri SELALU ber-role asesi.
  insert into public.user_roles (user_id, role, is_active) values (new.id, 'asesi', true);

  -- STR (berlaku seumur hidup bagi WNI — Permenkes 13/2025 Ps.138) & SIP (5 tahun)
  if nullif(new.raw_user_meta_data->>'str_number','') is not null then
    insert into public.professional_licenses
      (user_id, license_type, license_number, profession_id, issue_date, expiry_date, issuing_authority)
    values (new.id, 'str', trim(new.raw_user_meta_data->>'str_number'), v_profession,
            nullif(new.raw_user_meta_data->>'str_issue_date', '')::date,
            nullif(new.raw_user_meta_data->>'str_expiry_date', '')::date,
            'Konsil Tenaga Medis / Konsil Tenaga Kesehatan Indonesia');
  end if;

  if nullif(new.raw_user_meta_data->>'sip_number','') is not null then
    v_license := upper(trim(new.raw_user_meta_data->>'sip_number'));
    insert into public.professional_licenses
      (user_id, license_type, license_number, profession_id, issue_date, expiry_date, issuing_authority)
    values (new.id, 'sip', v_license, v_profession,
            nullif(new.raw_user_meta_data->>'sip_issue_date', '')::date,
            nullif(new.raw_user_meta_data->>'sip_expiry_date', '')::date,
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
    -- Bedakan sumber duplikasi agar pesan tidak menyesatkan
    get stacked diagnostics v_constraint = CONSTRAINT_NAME;
    if v_constraint like '%nik%' then
      raise exception 'NIK sudah terdaftar pada akun lain. Gunakan NIK sesuai KTP Anda atau hubungi pengelola.';
    elsif v_constraint like '%email%' then
      raise exception 'Email registrasi sudah terdaftar. Coba username lain atau hubungi pengelola.';
    else
      raise exception 'Username sudah digunakan. Silakan pilih username lain.';
    end if;
end $$;

-- Pastikan trigger terpasang (idempotent)
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- [R3] profiles masuk audit trigger (jejak perubahan profil & status akun)
-- ============================================================================
do $$
begin
  if not exists (
    select 1 from pg_trigger t join pg_proc p on p.oid = t.tgfoid
    where t.tgrelid = 'public.profiles'::regclass
      and t.tgname = 'trg_audit_profiles' and not t.tgisinternal
  ) then
    drop trigger if exists trg_audit_profiles on public.profiles;
    create trigger trg_audit_profiles
      after insert or update or delete on public.profiles
      for each row execute function public.audit_row_change();
    raise notice '[R3] Trigger audit profiles dipasang.';
  else
    raise notice '[R3] Trigger audit profiles sudah ada — dilewati.';
  end if;
end $$;
