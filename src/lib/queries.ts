"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CredentialingApplication, Facility, Profession, Profile, SystemSetting,
} from "./types";

/** Select penuh (detail 1 baris: operator/asesi/asesor, surat). */
export const APP_SELECT = `
  *,
  profiles:profiles!credentialing_applications_applicant_id_fkey(id, username, full_name, nik, phone, email, profession_id, facility_id, employment_status, status),
  professions:professions(id, code, name, category),
  facilities:facilities(id, code, name, sub_district),
  credentialing_periods:credentialing_periods(id, code, name)
`;

/**
 * Select RINGAN untuk daftar/dashboard: hanya kolom yang benar-benar
 * dirender. Menggantikan APP_SELECT (yang memakai "*" pada tabel utama)
 * pada halaman daftar — memangkas payload JSON per baris 60-80%.
 */
export const APP_SELECT_LIGHT = `
  id, application_number, type, status, applicant_id, facility_id, profession_id,
  current_stage, submitted_at, decided_at, completed_at, created_at, updated_at, revision_request,
  profiles:profiles!credentialing_applications_applicant_id_fkey(id, full_name, username),
  professions:professions(id, name),
  facilities:facilities(id, name)
`;

export interface FetchApplicationOpts {
  status?: string[];
  applicantId?: string;
  ids?: string[];
  select?: string;
  /** Batasi jumlah baris (default tanpa batas — wajib diberikan untuk daftar besar). */
  limit?: number;
}

export async function fetchApplications(
  sb: SupabaseClient,
  opts: FetchApplicationOpts = {}
): Promise<CredentialingApplication[]> {
  let q = sb
    .from("credentialing_applications")
    .select(opts.select ?? APP_SELECT)
    .order("updated_at", { ascending: false });
  if (opts.status?.length) q = q.in("status", opts.status);
  if (opts.applicantId) q = q.eq("applicant_id", opts.applicantId);
  if (opts.ids?.length) q = q.in("id", opts.ids);
  if (opts.limit) q = q.limit(opts.limit);
  const { data, error } = await q;
  if (error) throw error;
  // Select dinamis (penuh/ringan) — baris ringan adalah subset tipe penuh
  return (data as unknown as CredentialingApplication[]) ?? [];
}

export async function fetchSettings(sb: SupabaseClient, keys: string[]): Promise<Record<string, unknown>> {
  const { data } = await sb.from("system_settings").select("key, value").in("key", keys);
  const out: Record<string, unknown> = {};
  for (const row of (data as SystemSetting[]) ?? []) out[row.key] = row.value;
  return out;
}

export async function fetchFacility(sb: SupabaseClient, id?: string | null): Promise<Facility | null> {
  if (!id) return null;
  const { data } = await sb.from("facilities").select("*").eq("id", id).maybeSingle();
  return (data as Facility) ?? null;
}

export async function fetchMyProfile(sb: SupabaseClient, uid: string): Promise<Profile | null> {
  const { data } = await sb.from("profiles").select("*").eq("id", uid).maybeSingle();
  return (data as Profile) ?? null;
}

export async function fetchProfessions(sb: SupabaseClient): Promise<Profession[]> {
  const { data } = await sb.from("professions").select("*").eq("is_active", true).order("name");
  return (data as Profession[]) ?? [];
}

export async function fetchFacilities(sb: SupabaseClient): Promise<Facility[]> {
  const { data } = await sb.from("facilities").select("*").eq("is_active", true).order("name");
  return (data as Facility[]) ?? [];
}

export async function settingNumber(sb: SupabaseClient, key: string, def: number): Promise<number> {
  const v = await fetchSettings(sb, [key]);
  const raw = (v[key] as { value?: string })?.value;
  const n = parseInt(raw ?? "", 10);
  return Number.isFinite(n) ? n : def;
}

export async function fetchMyFacility(sb: SupabaseClient, uid: string): Promise<string | null> {
  // Satu pengguna dapat terdaftar di beberapa fasilitas: ambil kepala fasilitas
  // (role_in_facility='kepala') — selaras dengan is_facility_head_of di RLS —
  // utamakan yang is_primary. Tanpa ini, multi-baris membuat maybeSingle error.
  const { data, error } = await sb
    .from("facility_users")
    .select("facility_id")
    .eq("user_id", uid)
    .eq("role_in_facility", "kepala")
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) return null;
  return (data as { facility_id: string }[] | null)?.[0]?.facility_id ?? null;
}

/* ------------------------------------------------------------------ */
/* Agregasi dashboard (RPC SECURITY INVOKER — hasil mengikuti RLS)     */
/* ------------------------------------------------------------------ */

export interface SuperadminOverview {
  status_counts: Record<string, number>;
  profiles_total: number;
  facilities_total: number;
  facility_top: { name: string; value: number }[];
  profession_counts: { name: string; value: number }[];
}

/** Statistik dashboard superadmin — 1 request, dihitung database-side. */
export async function fetchSuperadminOverview(sb: SupabaseClient): Promise<SuperadminOverview> {
  const { data, error } = await sb.rpc("superadmin_overview");
  if (error) throw error;
  return (data as unknown as SuperadminOverview) ?? {
    status_counts: {}, profiles_total: 0, facilities_total: 0,
    facility_top: [], profession_counts: [],
  };
}

/** Distribusi jumlah pengajuan per status (mengikuti RLS pemanggil). */
export async function fetchStatusCounts(sb: SupabaseClient): Promise<Record<string, number>> {
  const { data, error } = await sb.rpc("app_status_counts");
  if (error) throw error;
  return (data as Record<string, number>) ?? {};
}

/** Status yang dihitung "sedang diproses aktif" */
export const ACTIVE_STATUSES = [
  "diajukan", "menunggu_verifikasi", "dalam_pemeriksaan", "perlu_perbaikan", "terverifikasi",
  "menunggu_penilaian", "dalam_penilaian", "menunggu_rekomendasi", "menunggu_persetujuan",
];
