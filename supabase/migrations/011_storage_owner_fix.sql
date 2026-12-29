-- =====================================================================
-- KREDENS Kukar — 011 STORAGE OWNER FIX (perbaikan gagal unggah foto)
-- =====================================================================
-- AKAR MASALAH: fungsi storage_owner_of() mengambil segmen path KE-2:
--   split_part('uuid/foto.jpg','/',2) = 'foto.jpg' → ::uuid = ERROR
-- Akibatnya SELURUH kebijakan Storage yang memanggil fungsi ini (insert,
-- select, update, delete pada profile-photos/documents/letters) melempar
-- error "invalid input syntax for type uuid" — upload foto/dokumen GAGAL
-- secara deterministik walau ukuran/rasio foto sudah benar.
--
-- PERBAIKAN: pemilik file = segmen PERTAMA path ({owner_uuid}/...),
-- sesuai konvensi path aplikasi yang tertulis pada installer:
--   documents/{owner_uuid}/application_{appId}/{nama-file}
--   profile-photos/{owner_uuid}/{nama-file}
-- Nilai yang tidak sesuai format UUID → NULL (gagal-tutup / fail-closed);
-- fungsi TIDAK PERNAH melempar error sehingga policy sehat.
-- Semua policy Storage tidak perlu diubah — hanya fungsi ini diganti.
-- Idempotent; tidak menyentuh data sama sekali.
-- =====================================================================

create or replace function public.storage_owner_of(obj_path text)
returns uuid
language sql
immutable
set search_path = public
as $$
  select case
    when coalesce(obj_path, '') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(/|$)'
    then split_part(obj_path, '/', 1)::uuid
    else null
  end;
$$;

-- Tidak ada perubahan GRANT: fungsi dipakai di dalam policy storage.
