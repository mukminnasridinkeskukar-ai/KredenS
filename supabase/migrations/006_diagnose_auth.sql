-- ============================================================================
-- KREDENS KUKAR — Migration 006: DIAGNOSTIK LOGIN & AUTORISASI (READ-ONLY)
-- ----------------------------------------------------------------------------
-- Fungsi: MENYAMPAIKAN LAPORAN kondisi database yang menyebabkan:
--   - login berhasil tetapi aplikasi menampilkan "belum memiliki peran aktif"
--   - HTTP 403 (permission denied) pada konsol browser
-- Tidak mengubah data apa pun (hanya SELECT + RAISE NOTICE).
--
-- CARA PAKAI
--   1) Ubah p_username bila akun Anda bukan `superadmin`.
--   2) Supabase SQL Editor → paste seluruh file → Run.
--   3) Baca output pada tab "Messages" (catatan [D1]..[D8]) — setiap catatan
--      memberi tahu masalah dan perbaikannya.
--   4) Hasil SELECT di bawah berguna bila perlu lampiran untuk pengelola/PIC.
--
-- Jalankan SETELAH migration 005 bila 006 menemukan masalah.
-- ============================================================================

do $$
declare
  p_username text := 'superadmin';   -- ubah bila username berbeda
  v_email text := lower(trim(p_username)) || '@users.kredenskukar.id';
  v_id uuid;
  v_rec record;
  v_bad int;
begin
  -- ---------------------------------------------------------------- [D1] auth
  select id, email_confirmed_at, banned_until, last_sign_in_at into v_rec
  from auth.users where lower(email) = v_email limit 1;
  if not found then
    raise notice '[D1] GAGAL: akun auth % tidak ada. Buat lewat supabase/buat_superadmin.sql.', v_email;
    return;
  end if;
  v_id := v_rec.id;
  raise notice '[D1] OK: akun auth ada (id=%). email_terkonfirmasi=%, banned=%, login_terakhir=%',
    v_id, (v_rec.email_confirmed_at is not null),
    (v_rec.banned_until is not null and v_rec.banned_until > now()),
    v_rec.last_sign_in_at;
  if v_rec.email_confirmed_at is null then
    raise notice '[D1] MASALAH: email belum terkonfirmasi — Authentication > Providers: matikan "Confirm email" atau set email_confirmed_at.';
  end if;

  -- ------------------------------------------------------------ [D2] identities
  if exists (select 1 from auth.identities where user_id = v_id and provider = 'email') then
    raise notice '[D2] OK: baris auth.identities (email) ada.';
  else
    raise notice '[D2] MASALAH: auth.identities KOSONG — login gagal/sintetis rusak. Perbaiki dengan migration 005 bagian [F7].';
  end if;

  -- -------------------------------------------------------------- [D3] profiles
  if exists (select 1 from public.profiles where id = v_id) then
    raise notice '[D3] OK: profiles ada (username=%).', (select username from public.profiles where id = v_id);
  else
    raise notice '[D3] MASALAH: profiles TIDAK ADA — trigger handle_new_user gagal saat akun dibuat. Perbaiki dengan migration 005 bagian [F7].';
  end if;

  -- ------------------------------------------------------------ [D4] user_roles
  select role, is_active into v_rec from public.user_roles where user_id = v_id order by created_at limit 1;
  if not found then
    raise notice '[D4] MASALAH UTAMA: tidak ada baris role untuk akun ini — aplikasi menampilkan "belum memiliki peran aktif". Perbaiki dengan migration 005 bagian [F7].';
  elsif v_rec.is_active then
    raise notice '[D4] OK: role=% aktif.', v_rec.role;
  else
    raise notice '[D4] MASALAH: role=% tetapi is_active=false → dianggap tidak punya peran. Aktifkan dengan migration 005 bagian [F7].', v_rec.role;
  end if;
  select count(*)::int into v_bad from public.user_roles where user_id = v_id and is_active group by user_id having count(*) > 1;
  if v_bad > 0 then
    raise notice '[D4] INFO: akun punya lebih dari 1 role aktif — aplikasi memilih role berprioritas tertinggi (superadmin dulu).';
  end if;

  -- --------------------------------------------- [D5] kolom & trigger user_roles
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='user_roles' and column_name='updated_at') then
    raise notice '[D5] OK: kolom user_roles.updated_at ada.';
  else
    raise notice '[D5] MASALAH: kolom user_roles.updated_at TIDAK ADA → setiap UPDATE role gagal (bug trigger touch_updated_at). Jalankan migration 005 bagian [F1].';
  end if;
  if exists (select 1 from pg_trigger where tgrelid = 'public.user_roles'::regclass and tgname = 'trg_touch_user_roles' and not tgisinternal) then
    raise notice '[D5] OK: trigger trg_touch_user_roles terpasang.';
  else
    raise notice '[D5] INFO: trigger trg_touch_user_roles tidak terpasang (tidak fatal; timestamp tidak ter-update). Migration 005 memasangnya ulang.';
  end if;

  -- ------------------------------------------------------------------- [D6] RLS
  if (select relrowsecurity from pg_class where oid = 'public.user_roles'::regclass) then
    raise notice '[D6] OK: RLS aktif pada user_roles.';
    if exists (select 1 from pg_policies where schemaname='public' and tablename='user_roles' and policyname='p_roles_select') then
      raise notice '[D6] OK: policy p_roles_select ada.';
    else
      raise notice '[D6] MASALAH: policy p_roles_select HILANG → pengguna tidak bisa membaca role sendiri (403/kosong). Jalankan migration 005 bagian [F4].';
    end if;
    if exists (select 1 from pg_policies where schemaname='public' and tablename='user_roles' and policyname='p_roles_write') then
      raise notice '[D6] OK: policy p_roles_write ada.';
    else
      raise notice '[D6] MASALAH: policy p_roles_write HILANG → Superadmin tidak bisa mengubah role via aplikasi. Jalankan migration 005 bagian [F4].';
    end if;
  else
    raise notice '[D6] MASALAH SERIUS: RLS NONAKTIF pada user_roles — data role dapat dibaca siapa pun. Jalankan migration 005 bagian [F4] segera.';
  end if;
  if exists (select 1 from pg_policies where schemaname='public' and tablename='profiles' and policyname='p_profiles_select') then
    raise notice '[D6] OK: policy p_profiles_select ada.';
  else
    raise notice '[D6] MASALAH: policy p_profiles_select HILANG → 403/gagal ambil profil setelah login. Jalankan migration 005 bagian [F4].';
  end if;

  -- ------------------------------------------------------ [D7] grants (HTTP 403)
  if has_table_privilege('authenticated','public.profiles','SELECT')
     and has_table_privilege('authenticated','public.user_roles','SELECT') then
    raise notice '[D7] OK: grant SELECT profiles & user_roles untuk authenticated ada.';
  else
    raise notice '[D7] MASALAH (penyebab 403): grant SELECT hilang untuk authenticated → PostgREST menjawab permission denied. Jalankan migration 005 bagian [F3].';
  end if;
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'is_superadmin'
  ) then
    if has_function_privilege('authenticated','public.is_superadmin()','EXECUTE') then
      raise notice '[D7] OK: fungsi is_superadmin dapat dipanggil authenticated.';
    else
      raise notice '[D7] MASALAH: revoke pada fungsi bantu RLS — jalankan migration 005 bagian [F3].';
    end if;
  else
    raise notice '[D7] MASALAH: fungsi is_superadmin tidak ada — jalankan migration 005 (atau INSTALL_LENGKAP.sql).';
  end if;

  -- ------------------------------------------------- [D8] kesehatan trigger RLS
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname='public' and p.proname='handle_new_user') then
    raise notice '[D8] OK: fungsi handle_new_user ada.';
  else
    raise notice '[D8] MASALAH: handle_new_user hilang → profil & role akun baru tidak terbentuk. Jalankan migration 005 bagian [F5].';
  end if;
  raise notice '=== DIAGNOSTIK SELESAI — baris [D*] MASALAH di atas menunjukkan bagian 005 yang harus dijalankan ===';
end $$;

-- ----------------------------------------------------------------------------
-- Data detail: seluruh baris role milik akun (untuk lampiran / pemeriksaan)
-- ----------------------------------------------------------------------------
select r.role, r.is_active, r.assigned_by, r.created_at
from public.user_roles r
where r.user_id = (
  select id from auth.users
  where lower(email) = lower('superadmin') || '@users.kredenskukar.id'
  limit 1
)
order by r.created_at;
