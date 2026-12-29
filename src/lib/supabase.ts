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

/** Email autentikasi sintetis dari username — deterministik, tidak menyimpan data. */
export function authEmailFor(username: string): string {
  return `${username.toLowerCase()}@users.kredenskukar.id`;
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
