-- ============================================================================
-- KREDENS KUKAR — Migration 002 (OPSIONAL): Data Demo untuk Pengujian
-- ----------------------------------------------------------------------------
-- HANYA UNTUK LINGKUNGAN PENGUJIAN. Jangan jalankan di produksi!
-- Membuat 1 akun per role + 1 pengajuan contoh yang berjalan penuh.
--
-- Password semua akun demo: Kredens#2026  (WAJIB diganti setelah demo,
-- atau nonaktifkan akun demo melalui menu Pengguna).
--
-- Cara pakai: tempel ke Supabase SQL Editor -> Run.
-- ============================================================================

-- 1. Akun demo via auth.users (password bcrypt, trigger handle_new_user
--    otomatis membuat profil + role default 'asesi')
--    PENTING: sejak migration 003, role TIDAK diambil dari metadata (keamanan).
--    Role demo ditetapkan eksplisit pada blok terpisah di bawah.
do $$
declare
  v_id uuid;
  u record;
begin
  for u in
    select * from (values
      ('superadmin.demo', 'Administrator Sistem', 'superadmin', null::uuid, null::uuid),
      ('operator.demo',   'Operator Dinkes Demo', 'operator', null::uuid, null::uuid),
      ('kepala.demo',     'Kepala Puskesmas Demo', 'kepala_puskesmas', (select id from public.facilities where code='PKM-TGR' limit 1), null::uuid),
      ('asesor.demo',     'Asesor Demo', 'asesor', null::uuid, null::uuid),
      ('asesi.demo',      'Asesi Demo (Tenaga Kesehatan)', 'asesi', (select id from public.facilities where code='PKM-TGR' limit 1), (select id from public.professions where code='SLT' limit 1))
    ) as t(username, full_name, role, facility_id, profession_id)
  loop
    select id into v_id from auth.users where lower(email) = u.username || '@users.kredenskukar.id';
    if v_id is null then
      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        created_at, updated_at, raw_user_meta_data
      ) values (
        '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
        u.username || '@users.kredenskukar.id',
        crypt('Kredens#2026', gen_salt('bf')),
        now(), now(), now(),
        jsonb_build_object(
          'username', u.username,
          'full_name', u.full_name,
          'role', u.role,
          'facility_id', u.facility_id,
          'profession_id', u.profession_id,
          'employment_status', 'PPPK',
          'contact_email', u.username || '@contoh.kukarkab.go.id'
        )
      );
    end if;
  end loop;
end $$;

-- 1.b Tetapkan role demo secara eksplisit (server-side, menggantikan role
--     bawaan 'asesi' dari trigger — hanya di lingkungan demo/testing)
do $$
declare
  u record;
  v_uid uuid;
begin
  for u in
    select * from (values
      ('superadmin.demo', 'superadmin'::public.user_role_enum),
      ('operator.demo',   'operator'::public.user_role_enum),
      ('kepala.demo',     'kepala_puskesmas'::public.user_role_enum),
      ('asesor.demo',     'asesor'::public.user_role_enum),
      ('asesi.demo',      'asesi'::public.user_role_enum)
    ) as t(username, role)
  loop
    select id into v_uid from public.profiles where username = u.username;
    if v_uid is not null then
      delete from public.user_roles where user_id = v_uid;
      insert into public.user_roles (user_id, role, is_active) values (v_uid, u.role, true);
    end if;
  end loop;
end $$;

-- 2. Kepala fasilitas + tenaga di unit
insert into public.facility_users (facility_id, user_id, role_in_facility)
select (select id from public.facilities where code='PKM-TGR' limit 1), p.id, 'kepala'
from public.profiles p join public.user_roles r on r.user_id = p.id
where p.username = 'kepala.demo'
on conflict (facility_id, user_id) do nothing;

insert into public.facility_users (facility_id, user_id, role_in_facility)
select (select id from public.facilities where code='PKM-TGR' limit 1), p.id, 'tenaga'
from public.profiles p
where p.username = 'asesi.demo'
on conflict (facility_id, user_id) do nothing;

-- 3. STR contoh untuk asesi demo
insert into public.professional_licenses (user_id, license_type, license_number, issue_date, expiry_date, issuing_authority)
select p.id, 'str', 'STR-DEMO-2024-001', '2024-01-15', '2034-01-15', 'Konsil Tenaga Kesehatan Indonesia'
from public.profiles p where p.username = 'asesi.demo'
on conflict (user_id, license_type, license_number) do nothing;

-- 4. Pengajuan contoh (status diajukan — langsung masuk alur operator)
insert into public.credentialing_applications
  (applicant_id, type, status, profession_id, facility_id, motivation, submitted_at, current_stage)
select p.id, 'kredensial_awal', 'diajukan', p.profession_id, p.facility_id,
  'Pengajuan demo untuk pengujian alur sistem.', now(), 'Diajukan'
from public.profiles p where p.username = 'asesi.demo'
and not exists (select 1 from public.credentialing_applications ca where ca.applicant_id = p.id);

-- 5. Pengumuman demo tambahan
insert into public.announcements (title, body, category, is_pinned)
select 'Sosialisasi Platform KREDENS Kukar',
  'Sosialisasi penggunaan platform kredensial digital bagi seluruh tenaga medis dan tenaga kesehatan Puskesmas di Kabupaten Kutai Kartanegara. Panduan tersedia pada halaman utama.',
  'informasi', false
where not exists (select 1 from public.announcements where title like 'Sosialisasi%');

select 'Data demo siap. Login dengan username: superadmin.demo / operator.demo / kepala.demo / asesor.demo / asesi.demo — password: Kredens#2026' as info;
