-- ============================================================================
-- KREDENS KUKAR — Migration 004a: FORMULIR REGISTRASI LENGKAP
--                   (Profesi ber-izin praktik + 32 Puskesmas Kukar + trigger)
-- ----------------------------------------------------------------------------
-- Idempotent — aman dijalankan berulang pada database yang sudah berjalan
-- (produksi maupun dev), setelah 001 + 003 (dan 002 bila dipakai).
-- Jalankan di Supabase Dashboard -> SQL Editor -> Run, lalu lanjut 004b.
--
-- Isi:
--   [R1] Daftar profesi lengkap: Tenaga Medis & Tenaga Kesehatan yang memiliki
--        STR + SIP (UU 17/2023 Ps.176-198, Permenkes 13/2025). Kode lama
--        dipertahankan (data pengajuan/izin tidak putus); hanya nama & kategori
--        dirapikan (Apoteker = tenaga medis; Ahli Farmasi -> Tenaga Teknis
--        Kefarmasian; nama profesi resmi sesuai registrasi Konsil).
--   [R2] 32 Puskesmas Kabupaten Kutai Kartanegara — nama resmi sesuai
--        menu "Puskesmas" situs Dinas Kesehatan Kukar (dinkes.kukarkab.go.id).
--        Kode 20 baris seed lama dipertahankan (nama/kecamatan diperbarui),
--        12 Puskesmas lain ditambahkan, total 32 (SIGA Kukar 2024: 32 Puskesmas
--        di 20 kecamatan).
--   [R3] Trigger handle_new_user: mencatat STR + SIP + jenjang pendidikan dari
--        metadata registrasi, memvalidasi username, dan menolak NIK ganda.
--   [R4] NIK unik (index parsial) + fungsi publik bagi formulir registrasi
--        untuk memeriksa ketersediaan username/NIK SEBELUM signUp
--        (GoTrue hanya mengembalikan "Database error saving new user").
-- ============================================================================

-- ----
------------------------------------------------------------------------
-- [R1] PROFESI BER-IZIN PRAKTIK
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- [R2] 32 PUSKESMAS KABUPATEN KUTAI KARTANEGARA
-- Nama sesuai menu Puskesmas (Wilayah Pantai / Tengah / Hulu) di
-- dinkes.kukarkab.go.id. Kecamatan mengikuti SIGA Kukar (32 Puskesmas / 20
-- kecamatan). Baris bertanda [?] kecamatannya INFERENSI (belum terkonfirmasi
-- sumber resmi) — periksa dan koreksi bila perlu melalui menu Fasilitas.
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- [R3] TRIGGER PENGGUNA BARU — registrasi lengkap (STR + SIP + pendidikan)
--      Keamanan migration 003 [S1] dipertahankan: role SELALU 'asesi'.
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- [R4] NIK UNIK + PEMERIKSAAN KESEDIAAN UNTUK FORMULIR REGISTRASI
-- ----------------------------------------------------------------------------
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

-- Catatan: jika data lama punya NIK ganda, index unik tidak dibuat (NOTICE).
-- Perbaiki duplikat lalu Run ulang file ini.
