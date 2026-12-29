-- ============================================================================
-- KREDENS KUKAR — Migration 004b: JENIS FASILITAS NON-PUSKESMAS
-- (klinik, apotek, tempat praktik mandiri, balai kesehatan, dinas kesehatan)
-- ----------------------------------------------------------------------------
-- Jalankan SETELAH 004a selesai (harus transaksi terpisah: nilai enum baru
-- PostgreSQL tidak boleh dipakai di transaksi yang sama dengan ADD VALUE).
-- Idempotent — aman dijalankan berulang.
--
-- Isi:
--   [F1] Tambah nilai enum facility_type_enum.
--   [F2] Seed baris pilihan umum untuk formulir registrasi. Nama unit konkret
--        (klinik/apotek/balai kesehatan tertentu) ditambahkan Superadmin lewat
--        menu "Fasilitas Kesehatan" atau import CSV — jangan menebak nama.
-- ============================================================================

-- [F1] Jenis fasilitas
alter type public.facility_type_enum add value if not exists 'apotek';
alter type public.facility_type_enum add value if not exists 'praktik_mandiri';
alter type public.facility_type_enum add value if not exists 'balai_kesehatan';
alter type public.facility_type_enum add value if not exists 'dinas_kesehatan';

-- [F2] Pilihan umum pada formulir registrasi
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
