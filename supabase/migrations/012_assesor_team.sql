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
