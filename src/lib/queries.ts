"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CredentialingApplication, Facility, Profession, Profile, SystemSetting,
} from "./types";

export const APP_SELECT = `
  *,
  profiles:profiles!credentialing_applications_applicant_id_fkey(id, username, full_name, nik, phone, email, profession_id, facility_id, employment_status, status),
  professions:professions(id, code, name, category),
  facilities:facilities(id, code, name, sub_district),
  credentialing_periods:credentialing_periods(id, code, name)
`;

export async function fetchApplications(
  sb: SupabaseClient,
  opts: { status?: string[]; applicantId?: string; ids?: string[] } = {}
): Promise<CredentialingApplication[]> {
  let q = sb.from("credentialing_applications").select(APP_SELECT).order("updated_at", { ascending: false });
  if (opts.status?.length) q = q.in("status", opts.status);
  if (opts.applicantId) q = q.eq("applicant_id", opts.applicantId);
  if (opts.ids?.length) q = q.in("id", opts.ids);
  const { data, error } = await q;
  if (error) throw error;
  return (data as CredentialingApplication[]) ?? [];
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

/** Status yang dihitung "sedang diproses aktif" */
export const ACTIVE_STATUSES = [
  "diajukan", "menunggu_verifikasi", "dalam_pemeriksaan", "perlu_perbaikan", "terverifikasi",
  "menunggu_penilaian", "dalam_penilaian", "menunggu_rekomendasi", "menunggu_persetujuan",
];
