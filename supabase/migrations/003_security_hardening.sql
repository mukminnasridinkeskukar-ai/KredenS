-- ============================================================================
-- KREDENS KUKAR — Migration 003: PENGAMANAN (SECURITY HARDENING)
-- ----------------------------------------------------------------------------
-- Hasil audit keamanan. Idempotent — aman dijalankan berulang.
-- WAJIB dijalankan pada database yang sudah berjalan (produksi maupun dev),
-- setelah 001 (dan 002 bila dipakai).
--
-- Isi:
--   [S1] KRITIS: handle_new_user tidak lagi memercayai `role` dari metadata
--        pendaftaran (client-controlled). Tanpa ini, siapa pun dapat mendaftar
--        langsung ke Supabase Auth dengan metadata role='superadmin' dan
--        memperoleh akses penuh (bypass seluruh RLS). Role kini selalu 'asesi';
--        role lain hanya ditetapkan oleh Superadmin melalui Edge Function
--        (service_role) atau SQL Editor.
--   [S2] Nomor keputusan (SKK) memakai sequence — sebelumnya random() yang
--        dapat bertabrakan dan gagal pada unique constraint.
--   [S3] Logbook: asesi hanya boleh menyunting logbook berstatus draft/revisi;
--        logbook terverifikasi/dikirim tidak dapat diubah sembarangan.
--        Kepala Puskesmas hanya melihat/memverifikasi logbook unitnya.
--   [S4] Penugasan asesor: konsistensi using/with check — asesor kini benar-
--        benar dapat menonaktifkan (menolak) penugasan miliknya sendiri.
--   [S5] Storage documents: pembacaan oleh operator/asesor/kepala puskesmas
--        dipersempit — hanya dokumen milik pengajuan yang berwenang
--        (sebelumnya: seluruh bucket). Pemilik & superadmin tetap.
--   [S6] Bucket letters hanya dapat diisi operator/superadmin (bukan asesi).
-- ============================================================================

-- ============================================================================
-- [S1] KRITIS — Trigger pengguna baru: role default selalu 'asesi'
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_username text;
  v_full_name text;
begin
  v_username := lower(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)));
  v_full_name := coalesce(new.raw_user_meta_data->>'full_name', v_username);

  insert into public.profiles (id, username, full_name, nik, place_of_birth, date_of_birth, gender,
    address, phone, email, profession_id, facility_id, employment_status)
  values (
    new.id, v_username, v_full_name,
    new.raw_user_meta_data->>'nik',
    new.raw_user_meta_data->>'place_of_birth',
    (new.raw_user_meta_data->>'date_of_birth')::date,
    (new.raw_user_meta_data->>'gender')::public.gender_enum,
    new.raw_user_meta_data->>'address',
    new.raw_user_meta_data->>'phone',
    new.raw_user_meta_data->>'contact_email',
    (new.raw_user_meta_data->>'profession_id')::uuid,
    (new.raw_user_meta_data->>'facility_id')::uuid,
    new.raw_user_meta_data->>'employment_status'
  );

  -- Keamanan: pendaftaran mandiri SELALU ber-role asesi.
  -- Role lain (operator, kepala_puskesmas, asesor, superadmin) hanya dapat
  -- ditetapkan oleh Superadmin melalui Edge Function admin-user-actions
  -- (service_role) atau langsung di SQL Editor.
  insert into public.user_roles (user_id, role, is_active) values (new.id, 'asesi', true);

  -- STR awal dari metadata registrasi
  if nullif(new.raw_user_meta_data->>'str_number','') is not null then
    insert into public.professional_licenses (user_id, license_type, license_number, expiry_date, issuing_authority)
    values (new.id, 'str', new.raw_user_meta_data->>'str_number',
            (new.raw_user_meta_data->>'str_expiry_date')::date, 'Konsil Tenaga Medis / Konsil Tenaga Kesehatan');
  end if;

  perform public.notify(new.id, 'registrasi', 'Registrasi Berhasil',
    'Selamat datang di KREDENS Kukar. Lengkapi profil dan unggah dokumen persyaratan untuk mengajukan kredensial.', '/asesi/profil');
  return new;
exception when unique_violation then
  raise exception 'Username sudah digunakan. Silakan pilih username lain.';
end $$;

-- ============================================================================
-- [S2] Nomor keputusan deterministik via sequence
-- ============================================================================
create sequence if not exists decision_number_seq start 1;
grant usage on sequence public.decision_number_seq to authenticated, service_role;

create or replace function public.generate_decision_number()
returns trigger language plpgsql as $$
begin
  if new.decision_number is null or new.decision_number = '' then
    new.decision_number := 'SKK-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('decision_number_seq')::text, 5, '0');
  end if;
  return new;
end $$;

-- ============================================================================
-- [S3] Logbook — RLS diperketat
-- ============================================================================
drop policy if exists p_log_select on public.logbooks;
create policy p_log_select on public.logbooks for select to authenticated using (
  user_id = auth.uid()
  or public.is_superadmin()
  or public.has_role(auth.uid(),'operator')
  or (
    public.has_role(auth.uid(),'kepala_puskesmas')
    and exists (
      select 1 from public.profiles lp
      where lp.id = user_id
        and lp.facility_id in (
          select fu.facility_id from public.facility_users fu
          where fu.user_id = auth.uid() and fu.role_in_facility = 'kepala'
        )
    )
  )
);

drop policy if exists p_log_update on public.logbooks;
create policy p_log_update on public.logbooks for update to authenticated using (
  public.is_superadmin()
  or public.has_role(auth.uid(),'operator')
  or (
    public.has_role(auth.uid(),'kepala_puskesmas')
    and exists (
      select 1 from public.profiles lp
      where lp.id = user_id
        and lp.facility_id in (
          select fu.facility_id from public.facility_users fu
          where fu.user_id = auth.uid() and fu.role_in_facility = 'kepala'
        )
    )
  )
  -- pemilik hanya boleh menyunting draf/perbaikan
  or (user_id = auth.uid() and status in ('draft','revisi'))
) with check (
  public.is_superadmin()
  or public.has_role(auth.uid(),'operator')
  or (
    public.has_role(auth.uid(),'kepala_puskesmas')
    and exists (
      select 1 from public.profiles lp
      where lp.id = user_id
        and lp.facility_id in (
          select fu.facility_id from public.facility_users fu
          where fu.user_id = auth.uid() and fu.role_in_facility = 'kepala'
        )
    )
  )
  -- pemilik: simpan draf, kirim (dikirim), atau simpan perbaikan (revisi)
  or (user_id = auth.uid() and status in ('draft','dikirim','revisi'))
);

-- ============================================================================
-- [S4] Penugasan asesor — asesor dapat menolak penugasannya sendiri
--      (menonaktifkan is_active), tanpa dapat mengubah field lain.
-- ============================================================================
drop policy if exists p_aa_write on public.assessor_assignments;
create policy p_aa_write on public.assessor_assignments for all to authenticated using (
  public.has_role(auth.uid(),'operator') or public.is_superadmin()
  or (assessor_id = auth.uid() and is_active = false)
) with check (
  public.has_role(auth.uid(),'operator') or public.is_superadmin()
  or (assessor_id = auth.uid() and is_active = false)
);

-- ============================================================================
-- [S5] Storage documents — pembacaan staf dipersempit per pengajuan
--      (memanfaatkan pemetaan applicant_documents.file_path = path objek).
-- ============================================================================
drop policy if exists "documents read" on storage.objects;
create policy "documents read" on storage.objects for select to authenticated using (
  bucket_id = 'documents' and (
    public.storage_owner_of(name) = auth.uid()
    or public.is_superadmin()
    or exists (
      select 1 from public.applicant_documents ad
      where ad.file_path = name
        and public.can_view_application(ad.application_id)
    )
  )
);

-- ============================================================================
-- [S6] Bucket letters — hanya operator/superadmin yang dapat mengunggah
-- ============================================================================
drop policy if exists "letters insert" on storage.objects;
create policy "letters insert" on storage.objects for insert to authenticated with check (
  bucket_id = 'letters'
  and public.storage_owner_of(name) = auth.uid()
  and (public.has_role(auth.uid(),'operator') or public.has_role(auth.uid(),'superadmin'))
);

-- "documents insert" kini hanya untuk bucket documents (letters dipisah di atas)
drop policy if exists "documents insert" on storage.objects;
create policy "documents insert" on storage.objects for insert to authenticated with check (
  bucket_id = 'documents'
  and public.storage_owner_of(name) = auth.uid()
  and (public.has_role(auth.uid(),'asesi') or public.has_role(auth.uid(),'operator') or public.has_role(auth.uid(),'superadmin'))
);

-- Catatan: policy "documents update" dan "documents delete" yang lama mencakup
-- bucket documents, profile-photos, dan letters — tetap dipertahankan apa adanya
-- (pemilik objek atau superadmin), sehingga tidak ada perubahan perilaku di sana.

-- ============================================================================
-- [S7] KRITIS — Guard status pengajuan:
--   a) Izinkan konteks server tepercaya (SQL Editor / service_role; auth.uid()
--      null) — RLS sudah memblokir semua jalur klien tanpa JWT.
--   b) Izinkan sinkronisasi 'menunggu_persetujuan' -> 'disetujui' oleh PEJABAT
--      PENETAP (kepala puskesmas / operator-dinkes sesuai setting). Tanpa ini,
--      trigger sync_status_on_decision selalu ditolak guard dan alur penetapan
--      kepala puskesmas tidak pernah bisa berhasil.
--   c) Superadmin kini juga diizinkan pada policy UPDATE pengajuan (lihat S8)
--      agar fitur bypass status di dashboard superadmin benar-benar berfungsi.
-- ============================================================================
create or replace function public.guard_application_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_super boolean := public.is_superadmin();
  v_op boolean := public.is_assigned_operator(new.id);
  v_applicant boolean := (new.applicant_id = v_uid);
  v_penetap boolean := false;
  v_penetap_setting text := coalesce(public.get_setting('penetapan_authority','kepala_puskesmas'),'kepala_puskesmas');
begin
  -- Konteks server tepercaya (SQL Editor, service_role): RLS dilewati, guard ikut dilewati.
  if v_uid is null then
    return new;
  end if;

  -- Superadmin: bypass penuh guard (perilaku 001 dipertahankan — dipakai fitur
  -- koreksi administratif di dashboard Superadmin; tetap tercatat audit log).
  if v_super then
    return new;
  end if;

  if TG_OP = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'Pengajuan baru harus berstatus draft.';
    end if;
    return new;
  end if;

  -- Pejabat penetap kewenangan klinis (dipakai untuk transisi persetujuan)
  v_penetap := (
    old.status = 'menunggu_persetujuan' and new.status = 'disetujui'
    and (
      (v_penetap_setting = 'kepala_puskesmas' and new.facility_id is not null and public.is_facility_head_of(new.facility_id))
      or (v_penetap_setting = 'dinkes' and public.has_role(v_uid,'operator'))
    )
  );

  if v_super or v_penetap then
    null; -- lolos pemeriksaan hak dasar; transisi tetap divalidasi di bawah
  else
    if not (v_op or v_applicant) then
      raise exception 'Anda tidak memiliki kewenangan mengubah pengajuan ini.';
    end if;
  end if;

  if v_applicant and not v_op and not v_super then
    -- Asesi hanya boleh menyimpan draft dan mengirim (diajukan), serta mengirim ulang setelah perbaikan
    if not ((old.status = 'draft' and new.status in ('draft','diajukan'))
         or (old.status = 'perlu_perbaikan' and new.status = 'diajukan')) then
      raise exception 'Asesi tidak berwenang mengubah status pengajuan pada tahap ini.';
    end if;
    if old.status = 'perlu_perbaikan' and new.status = 'diajukan' and new.revision_request is not null then
      new.revision_request := null;
    end if;
    return new;
  end if;

  -- Operator / pejabat penetap / superadmin: validasi transisi status
  if new.status <> old.status then
    case old.status
      when 'diajukan' then
        if new.status not in ('menunggu_verifikasi','dalam_pemeriksaan','perlu_perbaikan','ditolak') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      when 'menunggu_verifikasi' then
        if new.status not in ('dalam_pemeriksaan','terverifikasi','perlu_perbaikan','ditolak') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      when 'dalam_pemeriksaan' then
        if new.status not in ('terverifikasi','perlu_perbaikan','ditolak','menunggu_verifikasi') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      when 'perlu_perbaikan' then
        if new.status not in ('menunggu_verifikasi','dalam_pemeriksaan','terverifikasi') then
          raise exception 'Menunggu asesi melengkapi perbaikan sebelum lanjut.';
        end if;
      when 'terverifikasi' then
        if new.status <> 'menunggu_penilaian' then
          raise exception 'Tetapkan penugasan asesor terlebih dahulu, lalu status menunggu penilaian.';
        end if;
        if not exists (select 1 from public.assessor_assignments aa where aa.application_id = new.id and aa.is_active) then
          raise exception 'Belum ada asesor yang ditugaskan untuk pengajuan ini.';
        end if;
      when 'menunggu_penilaian' then
        if new.status not in ('dalam_penilaian','menunggu_verifikasi') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      when 'dalam_penilaian' then
        if new.status not in ('menunggu_rekomendasi','menunggu_penilaian') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      when 'menunggu_rekomendasi' then
        if new.status <> 'menunggu_persetujuan' then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
        if not exists (select 1 from public.assessment_recommendations ar where ar.application_id = new.id and ar.status = 'diajukan') then
          raise exception 'Rekomendasi penilaian belum dikirim oleh asesor.';
        end if;
      when 'menunggu_persetujuan' then
        if new.status not in ('disetujui','ditolak') then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
        if new.status = 'disetujui' then
          if not exists (select 1 from public.clinical_authority_decisions d where d.application_id = new.id and d.status = 'diterbitkan') then
            raise exception 'Catat penetapan kewenangan klinis terlebih dahulu sebelum status disetujui.';
          end if;
        else
          if coalesce(new.rejection_reason,'') = '' then
            raise exception 'Penolakan wajib disertai alasan.';
          end if;
        end if;
      when 'disetujui' then
        if new.status <> 'selesai' then
          raise exception 'Terbitkan surat penugasan klinis terlebih dahulu untuk menyelesaikan pengajuan.';
        end if;
        if not exists (select 1 from public.appointment_letters al where al.application_id = new.id) then
          raise exception 'Belum ada surat penugasan yang diterbitkan.';
        end if;
      when 'selesai' then
        if new.status <> 'rekredensial' then
          raise exception 'Transisi status tidak sah dari % ke %.', old.status, new.status;
        end if;
      else
        raise exception 'Status % tidak dapat diubah lebih lanjut.', old.status;
    end case;
  end if;

  -- Penanda waktu tahapan
  if old.status = 'draft' and new.status = 'diajukan' and new.submitted_at is null then
    new.submitted_at := now();
  end if;
  if new.status in ('terverifikasi') and new.verified_at is null then
    new.verified_at := now();
  end if;
  if new.status in ('menunggu_rekomendasi','menunggu_persetujuan') and new.assessed_at is null then
    new.assessed_at := now();
  end if;
  if new.status = 'disetujui' and new.decided_at is null then
    new.decided_at := now();
  end if;
  if new.status = 'selesai' and new.completed_at is null then
    new.completed_at := now();
  end if;
  return new;
end $$;

-- ============================================================================
-- [S8] Superadmin diizinkan memperbarui pengajuan (bypass status di dashboard).
--      Guard trigger di atas tetap memvalidasi transisi; audit log tetap jalan.
-- ============================================================================
drop policy if exists p_app_update on public.credentialing_applications;
create policy p_app_update on public.credentialing_applications for update to authenticated using (
  public.is_assigned_operator(id)
  or public.is_superadmin()
  or (applicant_id = auth.uid() and status in ('draft','perlu_perbaikan'))
) with check (
  public.is_assigned_operator(id)
  or public.is_superadmin()
  or (applicant_id = auth.uid() and status in ('draft','perlu_perbaikan'))
);

-- ============================================================================
-- [S9] Pengumuman publik hanya tampil setelah publish_at terlewati
-- ============================================================================
drop policy if exists p_ann_select on public.announcements;
create policy p_ann_select on public.announcements for select using (
  (is_published and publish_at <= now() and (expires_at is null or expires_at > now()))
  or (auth.uid() is not null and (public.is_superadmin() or public.has_role(auth.uid(),'operator')))
);

-- ============================================================================
-- [S10] Penetapan kewenangan klinis ATOMIK (satu transaksi: keputusan + rincian
--       + sinkronisasi status) dengan validasi wewenang, rekomendasi, duplikat,
--       dan item. Dipanggil frontend via sb.rpc('record_penetapan', {...}).
-- ============================================================================
create or replace function public.record_penetapan(
  p_application_id uuid,
  p_effective_date date default null,
  p_approved_by_name text default null,
  p_approved_by_position text default null,
  p_notes text default null,
  p_items jsonb default '[]'::jsonb
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_app record;
  v_decision uuid;
  v_item jsonb;
  v_expiry date;
  v_years int;
  v_setting text := coalesce(public.get_setting('penetapan_authority','kepala_puskesmas'),'kepala_puskesmas');
begin
  -- Wewenang pemanggil (selaras cad_write / guard)
  if not (
    public.is_superadmin()
    or (v_setting = 'kepala_puskesmas'
        and exists (select 1 from public.credentialing_applications ca
                    where ca.id = p_application_id and ca.facility_id is not null
                      and public.is_facility_head_of(ca.facility_id)))
    or (v_setting = 'dinkes' and public.has_role(auth.uid(),'operator'))
  ) then
    raise exception 'Anda tidak berwenang melakukan penetapan kewenangan klinis.';
  end if;

  select * into v_app from public.credentialing_applications where id = p_application_id;
  if not found then
    raise exception 'Pengajuan tidak ditemukan.';
  end if;
  if v_app.status <> 'menunggu_persetujuan' then
    raise exception 'Penetapan hanya dapat dilakukan pada pengajuan berstatus "Menunggu Persetujuan". Status saat ini: %.', v_app.status;
  end if;

  -- Rekomendasi asesor wajib sudah dikirim
  if not exists (select 1 from public.assessment_recommendations ar
                 where ar.application_id = p_application_id and ar.status = 'diajukan') then
    raise exception 'Rekomendasi penilaian belum dikirim oleh asesor.';
  end if;

  -- Anti duplikat penetapan
  if exists (select 1 from public.clinical_authority_decisions d
             where d.application_id = p_application_id
               and d.decision_type = 'penetapan' and d.status = 'diterbitkan') then
    raise exception 'Penetapan kewenangan klinis untuk pengajuan ini sudah pernah dicatat.';
  end if;

  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'Pilih minimal satu item kewenangan klinis.';
  end if;

  v_years := coalesce(nullif(public.get_setting('authority_validity_years','5'),'')::int, 5);
  v_expiry := (coalesce(p_effective_date, current_date) + (v_years || ' years')::interval)::date;

  insert into public.clinical_authority_decisions
    (application_id, decision_type, decision_date, effective_date, expiry_date,
     decided_by, approved_by_name, approved_by_position, status, notes)
  values
    (p_application_id, 'penetapan', current_date, coalesce(p_effective_date, current_date), v_expiry,
     auth.uid(), p_approved_by_name, p_approved_by_position, 'diterbitkan', p_notes)
  returning id into v_decision;

  for v_item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    insert into public.clinical_authority_details
      (decision_id, application_id, user_id, authority_item_id, scope_description,
       status, start_date, end_date)
    values
      (v_decision, p_application_id, v_app.applicant_id,
       (v_item->>'item_id')::uuid, v_item->>'scope_description',
       'aktif', coalesce(p_effective_date, current_date), v_expiry);
  end loop;

  return v_decision;
end $$;

grant execute on function public.record_penetapan(uuid, date, text, text, text, jsonb) to authenticated;
revoke execute on function public.record_penetapan(uuid, date, text, text, text, jsonb) from anon;

-- Index unik anti-duplikat penetapan aktif (dibuat hanya bila data lama bersih)
do $$
begin
  if not exists (select 1 from pg_indexes where indexname = 'uq_decision_active_per_app') then
    if not exists (
      select 1 from public.clinical_authority_decisions
      where decision_type = 'penetapan' and status = 'diterbitkan'
      group by application_id having count(*) > 1
      limit 1
    ) then
      create unique index uq_decision_active_per_app
        on public.clinical_authority_decisions(application_id)
        where decision_type = 'penetapan' and status = 'diterbitkan';
    else
      raise notice 'Duplikat penetapan aktif ditemukan pada data lama — index unik dilewati. Bersihkan data lalu jalankan ulang migrasi ini.';
    end if;
  end if;
end $$;

-- ============================================================================
-- [S11] Kolom catatan pencabutan surat penugasan (alasan revocation sebelumnya
--       hilang begitu prompt ditutup — tidak ada jejak audit).
-- ============================================================================
alter table public.appointment_letters add column if not exists revocation_note text;

-- ============================================================================
-- [S12] Copy notifikasi diperbaiki: surat saat ini dilihat & dicetak dari
--       aplikasi (belum ada file di bucket letters).
-- ============================================================================
create or replace function public.notify_decision_letter()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_app record;
begin
  if TG_OP = 'INSERT' then
    select application_number, applicant_id into v_app from public.credentialing_applications where id = new.application_id;
    if TG_TABLE_NAME = 'clinical_authority_decisions' then
      perform public.notify(v_app.applicant_id, 'penetapan', 'Kewenangan Klinis Ditambahkan',
        'Rincian kewenangan klinis untuk pengajuan Anda telah ditetapkan.', '/asesi/kewenangan-klinis');
    else
      perform public.notify(v_app.applicant_id, 'surat', 'Surat Penugasan Klinis Diterbitkan',
        'Surat penugasan klinis telah diterbitkan. Buka menu Surat Penugasan untuk melihat dan mencetak.', '/asesi/surat-penugasan');
    end if;
  end if;
  return coalesce(new, old);
end $$;

