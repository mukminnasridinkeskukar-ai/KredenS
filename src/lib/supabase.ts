"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const envConfigured =
  SUPABASE_URL.startsWith("http") && SUPABASE_ANON_KEY.length > 20;

let client: SupabaseClient | null = null;

/** Klien Supabase sisi browser (session aman via cookie). */
export function getSupabase(): SupabaseClient | null {
  if (!envConfigured) return null;
  if (!client) {
    client = createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return client;
}

/**
 * Domain email sintetis untuk login username → email.
 * CATATAN VALIDASI SUPABASE: GoTrue versi baru menolak email dengan domain yang
 * tidak valid (tanpa DNS/MX) — bila domain bawaan ditolak ("Email address ... is
 * invalid"), ganti ke domain nyata yang Anda kuasai:
 *   1) Set NEXT_PUBLIC_AUTH_EMAIL_DOMAIN di Cloudflare Pages (mis. kukarkab.go.id)
 *   2) Jalankan supabase/migrations/008_ganti_domain_email.sql dengan domain SAMA
 *   3) Deploy ulang Edge Function dengan secret AUTH_EMAIL_DOMAIN bernilai sama
 */
export const AUTH_EMAIL_DOMAIN = process.env.NEXT_PUBLIC_AUTH_EMAIL_DOMAIN ?? "users.kredenskukar.id";

/** Email autentikasi sintetis dari username — deterministik, tidak menyimpan data. */
export function authEmailFor(username: string): string {
  return `${username.toLowerCase()}@${AUTH_EMAIL_DOMAIN}`;
}

export function isDbError(err: unknown): err is { message: string; code?: string; hint?: string; details?: string } {
  return typeof err === "object" && err !== null && "message" in err;
}

export function dbErrorMessage(err: unknown): string {
  if (isDbError(err)) {
    const m = err.message || "";
    if (m.toLowerCase().includes("already registered")) {
      return "Data/username sudah terdaftar. Periksa kembali.";
    }
    if (m.toLowerCase().includes("database error saving new user")) {
      return "Registrasi ditolak server saat membuat profil: umumnya karena NIK atau username sudah terdaftar, atau data tidak lengkap. Coba username lain dan pastikan NIK 16 digit belum pernah didaftarkan. Bila berulang, hubungi PIC.";
    }
    if (m.toLowerCase().includes("email not confirmed")) {
      return "Akun belum dikonfirmasi. Buka tautan konfirmasi yang dikirim ke email, atau hubungi PIC bila konfirmasi email dimatikan.";
    }
    if (/email address .* is invalid/i.test(m)) {
      return "Registrasi ditolak: Supabase menolak domain email sintetis karena tidak lolos validasi domain. Solusi: (1) cek Authentication → Sign In/Sign Up di Dashboard dan nonaktifkan pemblokiran domain, atau (2) ganti ke domain nyata milik Anda — jalankan migration 008_ganti_domain_email.sql, set NEXT_PUBLIC_AUTH_EMAIL_DOMAIN di Cloudflare Pages, dan set secret AUTH_EMAIL_DOMAIN pada Edge Function (lihat panduan).";
    }
    if (m.includes("duplicate key")) {
      // Pembeda agar duplikasi penilaian/kewenangan tidak salah diterjemahkan
      if (m.includes("assessment_details")) return "Skor untuk item ini sudah tersimpan. Muat ulang penilaian.";
      if (m.includes("assessor_evaluations")) return "Penilaian untuk instrumen ini sudah ada. Muat ulang halaman.";
      if (m.includes("nik")) return "NIK sudah terdaftar pada akun lain. Gunakan NIK sesuai KTP Anda.";
      return "Data sudah terdaftar. Periksa kembali (duplikat).";
    }
    if (m.includes("Row Level Security") || m.includes("violates row-level")) {
      return "Anda tidak memiliki kewenangan untuk aksi ini.";
    }
    if (m.includes("Operator")) return m;
    return m.length > 220 ? m.slice(0, 220) + "…" : m;
  }
  return "Terjadi kesalahan. Coba lagi.";
}
