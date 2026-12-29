-- ============================================================================
-- KREDENS KUKAR — BUAT AKUN SUPERADMIN LANGSUNG VIA SQL (tanpa registrasi web)
-- ----------------------------------------------------------------------------
-- Dijalankan sekali di: Supabase Dashboard -> SQL Editor -> Run
-- Idempotent: aman dijalankan berulang (akun yang sudah ada tidak dibuat dua kali).
--
-- CARA PAKAI
--   1) Ubah tiga nilai pada blok "PENGATURAN" di bawah:
--        p_username   : 3-30 karakter, huruf kecil/angka/._-   (untuk login)
--        p_password   : minimal 8 karakter — WAJIB diganti setelah login pertama
--        p_full_name  : nama tampil Superadmin
--   2) Run. Pesan hasil muncul pada tab "Messages"/"Results".
--   3) Login di aplikasi dengan username + password di atas.
--
-- PRASYARAT
--   - supabase/INSTALL_LENGKAP.sql (atau 001 + 003 + 005) sudah dijalankan → trigger
--     handle_new_user aktif dan trigger touch_updated_at sudah defensif (005).
--     Jika script ini pernah GAGAL dengan pesan 'record "new" has no field
--     "updated_at"', jalankan supabase/migrations/005_fix_auth_login_rls.sql
--     terlebih dahulu — migration itu juga memperbaiki profil/role akun superadmin
--     yang tertinggal karena kegagalan sebelumnya.
--   - Authentication -> Providers -> Email -> "Confirm email" DINONAKTIFKAN
--     (login memakai email sintetis username@users.kredenskukar.id).
--
-- KEAMANAN
--   - Password disimpan sebagai hash bcrypt (pgcrypto), tidak pernah plaintext.
--   - Role tidak diambil dari metadata (trigger selalu membuat 'asesi'); role
--     'superadmin' ditetapkan eksplisit di bawah — hanya mungkin lewat SQL/CLI.
--   - Setelah selesai, jangan tinggalkan file berisi password di repo.
-- ============================================================================

do $$
declare
  -- ===================== PENGATURAN (UBAH DI SINI) =====================
  p_username  text := 'superadmin';
  p_password  text := 'GantiPassword#2026';
  p_full_name text := 'Administrator KREDENS Kukar';
  p_phone     text := null;   -- opsional
  p_email     text := null;   -- email kontak nyata (opsional, bukan untuk login)
  p_domain    text := 'users.kredenskukar.id'; -- SAMAKAN dengan NEXT_PUBLIC_AUTH_EMAIL_DOMAIN / migration 008 bila domain sudah diganti
  -- =====================================================================
  v_id      uuid;
  v_email   text := lower(p_username) || '@' || p_domain;
  v_created boolean := false;
  v_facility uuid;
begin
  p_username := lower(trim(p_username));
  if p_username !~ '^[a-z0-9._-]{3,30}$' then
    raise exception 'Username harus 3-30 karakter (huruf kecil, angka, . _ -).';
  end if;
  if length(p_password) < 8 then
    raise exception 'Password minimal 8 karakter.';
  end if;

  select id into v_id from auth.users where lower(email) = v_email;
  select id into v_facility from public.facilities where code = 'DINKES' limit 1;

  if v_id is null then
    -- Akun auth baru. Trigger on_auth_user_created otomatis membuat profiles,
    -- user_roles (asesi), notifikasi; metadata menjaga konsistensi profil.
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data
    ) values (
      '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
      v_email, crypt(p_password, gen_salt('bf', 10)),
      now(), now(), now(),
      jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
      jsonb_build_object(
        'username', p_username, 'full_name', p_full_name,
        'phone', p_phone, 'contact_email', p_email,
        'facility_id', v_facility, 'employment_status', 'PNS'
      )
    ) returning id into v_id;
    v_created := true;

    -- Identitas email (GoTrue memerlukannya untuk login email+password)
    insert into auth.identities (
      provider_id, user_id, provider, identity_data, last_sign_in_at, created_at, updated_at
    ) values (
      v_id::text, v_id, 'email',
      jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true,
                         'phone_verified', false),
      now(), now(), now()
    );
  else
    raise notice 'Akun dengan username "%" sudah ada (id %) — tidak dibuat ulang. Profil/role diperbarui agar tetap superadmin.', p_username, v_id;
  end if;

  -- Lengkapi profil (jangan menimpa data yang sudah diisi bila akun sudah ada)
  update public.profiles set
    full_name       = coalesce(full_name, p_full_name),
    phone           = coalesce(phone, p_phone),
    email           = coalesce(email, p_email),
    facility_id     = coalesce(facility_id, v_facility),
    status          = 'aktif',
    profession_id   = profession_id
  where id = v_id;

  -- Tetapkan role superadmin aktif (ganti role bawaan 'asesi' dari trigger)
  delete from public.user_roles where user_id = v_id and role = 'asesi';
  insert into public.user_roles (user_id, role, is_active)
  values (v_id, 'superadmin', true)
  on conflict (user_id, role) do update set is_active = true;

  -- jejak audit
  insert into public.audit_logs (user_id, user_label, action, entity_type, entity_id, changes)
  values (v_id, p_full_name, case when v_created then 'INSERT:superadmin_sql' else 'UPDATE:superadmin_sql' end,
          'user_roles', v_id::text,
          jsonb_build_object('username', p_username, 'role', 'superadmin', 'created', v_created));

  raise notice 'SELESAI. Login: username=%  password=(sesuai p_password di file ini)  dibuat_baru=%', p_username, v_created;
end $$;

-- Verifikasi (harus mengembalikan 1 baris dengan role = superadmin)
select p.username, p.full_name, r.role, r.is_active, u.email, u.email_confirmed_at is not null as email_terkonfirmasi
from public.profiles p
join public.user_roles r on r.user_id = p.id
join auth.users u on u.id = p.id
where r.role = 'superadmin' and r.is_active;

-- ============================================================================
-- OPSIONAL: ANGKAT PENGGUNA TERDAFTAR MENJADI SUPERADMIN
-- Hapus tanda "--" pada blok berikut, ganti username, lalu Run hanya blok ini.
-- ============================================================================
-- update public.user_roles set role = 'superadmin', is_active = true
-- where role = 'asesi'
--   and user_id = (select id from public.profiles where username = 'username.yang.sudah.registrasi');
-- insert into public.audit_logs (user_id, user_label, action, entity_type, entity_id, changes)
-- select p.id, p.full_name, 'UPDATE:superadmin_sql', 'user_roles', p.id::text,
--        jsonb_build_object('username', p.username, 'role', 'superadmin')
-- from public.profiles p where p.username = 'username.yang.sudah.registrasi';
-- ============================================================================
