-- =====================================================================
-- KREDENS Kukar — 009 PERFORMANCE OPTIMIZATION
-- =====================================================================
-- Tujuan: mempercepat query tanpa mengubah hak akses, RLS semantik, role,
-- struktur data, maupun isi data. Seluruh pernyataan idempotent (aman
-- dijalankan ulang). Tidak ada DROP TABLE / DROP COLUMN / DELETE data.
--
-- Isi:
--   [P1] Index untuk pola query aktual (RLS + halaman daftar/dashboard)
--   [P2] can_view_application() ditulis ulang sebagai SQL function ringkas
--        (semantik sama, tanpa overhead PL/pgSQL per baris)
--   [P3] Policy SELECT pada tabel berlalu lintas tinggi memakai pola
--        initplan "(select auth.uid())" — dievaluasi SEKALI per statement,
--        bukan per baris (panduan resmi Supabase untuk RLS cepat)
--   [P4] RPC agregasi statistik dashboard (SECURITY INVOKER — tetap
--        mengikuti RLS pemanggil) agar dashboard tidak lagi mengunduh
--        seluruh tabel untuk menghitung angka di browser
--
-- Sumber prioritas: Supabase Query Performance + pola query frontend.
-- Jalankan di SQL Editor Supabase, lalu jalankan bagian [P5] ANALYZE.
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
