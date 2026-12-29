-- ============================================================================
-- KREDENS KUKAR — Migration 008: GANTI DOMAIN EMAIL SINTETIS
-- ----------------------------------------------------------------------------
-- LATAR BELAKANG
--   Login KREDENS memakai email sintetis: username@users.kredenskukar.id.
--   Supabase Auth versi baru MEMVALIDASI domain email saat signUp/login —
--   domain tanpa DNS/MX yang valid ditolak dengan error 400:
--     "Email address "x@users.kredenskukar.id" is invalid"
--   Akibatnya registrasi mandiri dan (bila domain baru ditolak saat login)
--   seluruh login gagal.
--
-- KEPUTUSAN YANG HARUS DIAMBIL SEBELUM MENJALANKAN (pilih SATU):
--
--   OPSI 1 — PERTAHANKAN domain, buka validasinya (tanpa migration ini):
--     a) Dashboard → Authentication → Sign In / Sign Up (atau Providers → Email)
--        → nonaktifkan "Block disposable email addresses" / pemblokiran domain
--        yang tersedia pada versi dashboard Anda, ATAU
--     b) Bila Anda MEMILIKI domain kredenskukar.id: tambahkan DNS record untuk
--        subdomain `users` (contoh: MX `users 10 mail.kukarkab.go.id` atau
--        A record yang valid) agar validasi domain lulus. Tidak ada perubahan
--        kode yang diperlukan pada opsi ini.
--
--   OPSI 2 — GANTI DOMAIN ke domain nyata milik Anda (jalankan migration ini):
--     1) Ubah p_domain_baru di blok PENGATURAN di bawah (mis. kukarkab.go.id
--        atau subdomain yang Anda kendalikan DNS-nya).
--     2) Jalankan migration ini di SQL Editor → SEMUA akun lama ikut pindah
--        (username login TIDAK berubah; hanya domain email internalnya).
--     3) Set environment variable di Cloudflare Pages:
--        NEXT_PUBLIC_AUTH_EMAIL_DOMAIN = <p_domain_baru>  → deploy ulang.
--     4) Set secret di Supabase (CLI): supabase secrets set AUTH_EMAIL_DOMAIN=<p_domain_baru>
--        (atau Edge Functions → Secrets di Dashboard) → fungsi tetap konsisten
--        untuk akun baru.
--     5) Jalankan ulang supabase/buat_superadmin.sql? TIDAK PERLU — akun lama
--        sudah dipindahkan oleh migration ini.
--
-- AMAN & IDEMPOTENT:
--   - Hanya memperbarui email auth.users + auth.identities yang menggunakan
--     domain LAMA; username, profil, role, dan password tidak tersentuh.
--   - Aman dijalankan berulang (baris dengan domain baru tidak tersentuh lagi).
--   - Jangan lupa Authentication → Providers → Email: "Confirm email"
--     disarankan NONAKTIF (login memakai email sintetis tanpa email nyata).
-- ============================================================================

do $$
declare
  -- ======================= PENGATURAN (WAJIB DIUBAH) =======================
  p_domain_baru text := 'kukarkab.go.id';            -- ganti ke domain Anda
  p_domain_lama text := 'users.kredenskukar.id';
  -- =========================================================================
  v_users int;
  v_idents int;
begin
  if p_domain_baru = p_domain_lama then
    raise notice 'Domain baru sama dengan domain lama — tidak ada yang perlu dilakukan.';
    return;
  end if;

  -- 1) Pindahkan email semua akun (local part dipertahankan)
  update auth.users
     set email = regexp_replace(email, '@' || p_domain_lama || '$', '@' || p_domain_baru)
   where email like '%@' || p_domain_lama;
  get diagnostics v_users = ROW_COUNT;

  -- 2) Sinkronkan identity_data pada auth.identities (dipakai GoTrue)
  update auth.identities
     set identity_data = jsonb_set(
           identity_data,
           '{email}',
           to_jsonb(regexp_replace(identity_data->>'email', '@' || p_domain_lama || '$', '@' || p_domain_baru))
         )
   where provider = 'email'
     and identity_data->>'email' like '%@' || p_domain_lama;
  get diagnostics v_idents = ROW_COUNT;

  raise notice 'SELESAI: % akun auth dan % identity dipindahkan dari @% ke @%.', v_users, v_idents, p_domain_lama, p_domain_baru;
  raise notice 'LANGKAH BERIKUTNYA: set NEXT_PUBLIC_AUTH_EMAIL_DOMAIN=% di Cloudflare Pages dan AUTH_EMAIL_DOMAIN=% sebagai secret Edge Function, lalu deploy ulang frontend & fungsi.', p_domain_baru, p_domain_baru;
end $$;

-- ============================================================================
-- VERIFIKASI — harus menampilkan akun dengan domain BARU (tidak ada yang lama)
-- ============================================================================
select email, email_confirmed_at is not null as terkonfirmasi
from auth.users
where email like '%@' || (case
      when exists (select 1 from auth.users where email like '%@users.kredenskukar.id')
      then 'users.kredenskukar.id'
      else 'kukarkab.go.id'
    end)
order by created_at desc
limit 20;
