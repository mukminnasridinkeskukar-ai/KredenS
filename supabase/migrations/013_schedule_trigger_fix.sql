-- =====================================================================
-- KREDENS Kukar — 013 SCHEDULE TRIGGER FIX (Tambah Jadwal 400)
-- =====================================================================
-- AKAR MASALAH: fungsi trigger notify_schedule_change() memakai variabel
-- v_owner TANPA deklarasi. PL/pgSQL mengompilasi fungsi saat eksekusi
-- pertama → setiap INSERT ke schedules (menu Tambah Jadwal) gagal dengan
--   ERROR: "v_owner" is not a known variable
-- dan tampil di frontend sebagai 400 pada /rest/v1/schedules.
--
-- PERBAIKAN: deklarasikan v_owner uuid. Semantik tidak berubah —
-- notifikasi "Jadwal Kredensial" tetap dikirim ke pemilik pengajuan
-- bila jadwal terkait sebuah pengajuan (application_id terisi).
-- Idempotent; tidak menyentuh data.
--
-- AUDIT MENYELURUH: seluruh 29 fungsi PL/pgSQL dipindai statis untuk
-- variabel tanpa deklarasi — hanya fungsi ini yang bermasalah, dan
-- diverifikasi kembali lewat uji eksekusi trigger per tabel.
--
-- TEMUAN AUDIT KEDUA: tabel facility_users tidak memiliki kolom
-- updated_at padahal trigger touch_updated_at terpasang → SETIAP UPDATE
-- facility_users gagal ("record new has no field updated_at") — termasuk
-- penyimpanan penugasan fasilitas di panel Superadmin/Operator.
-- Perbaikan: tambahkan kolom (non-destruktif, nilai awal = created_at).
-- =====================================================================

alter table public.facility_users
  add column if not exists updated_at timestamptz;

update public.facility_users set updated_at = created_at where updated_at is null;

create or replace function public.notify_schedule_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
