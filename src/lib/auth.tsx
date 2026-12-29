"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabase, envConfigured } from "./supabase";
import type { Profile, UserRole } from "./types";

/** Urutan prioritas role efektif bila satu akun memiliki lebih dari satu role aktif. */
export const ROLE_PRIORITY: UserRole[] = ["superadmin", "operator", "kepala_puskesmas", "asesor", "asesi"];

export interface AuthQueryError {
  /** Tabel/konteks query yang gagal: "profiles" | "user_roles" | "session" */
  source: "profiles" | "user_roles" | "session";
  /** Kode error PostgREST/HTTP bila tersedia (mis. "42501", "PGRST106", "403") */
  code?: string;
  message: string;
}

export interface AuthState {
  ready: boolean;
  envReady: boolean;
  user: User | null;
  profile: Profile | null;
  role: UserRole | null;
  /** Error terakhir saat mengambil profil/role — dipakai untuk pesan yang jujur. */
  roleError: AuthQueryError | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthCtx = createContext<AuthState>({
  ready: false,
  envReady: false,
  user: null,
  profile: null,
  role: null,
  roleError: null,
  refreshProfile: async () => {},
  signOut: async () => {},
});

interface ResolveResult {
  profile: Profile | null;
  role: UserRole | null;
  error: AuthQueryError | null;
}

/** Pilih role efektif: prioritas tertinggi dulu, baru urutan waktu. */
export function pickEffectiveRole(roles: unknown[]): UserRole | null {
  for (const p of ROLE_PRIORITY) {
    if (roles.includes(p)) return p;
  }
  return (roles[0] as UserRole) ?? null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [roleError, setRoleError] = useState<AuthQueryError | null>(null);
  const inflight = useRef<Promise<ResolveResult> | null>(null);
  // Penyegaran berkala saat tab kembali aktif — role yang berubah / dicabut
  // terdeteksi tanpa menunggu reload (RLS tetap batas keamanan utama).
  const lastCheck = useRef<number>(0);

  const loadProfile = useCallback(async (uid: string): Promise<ResolveResult> => {
    const sb = getSupabase();
    if (!sb) return { profile: null, role: null, error: null };
    // Single-flight: cegah permintaan API ganda paralel (login + event auth)
    if (inflight.current) return inflight.current;
    const job = (async (): Promise<ResolveResult> => {
      const [p, r] = await Promise.all([
        sb.from("profiles").select("*").eq("id", uid).maybeSingle(),
        sb.from("user_roles").select("role").eq("user_id", uid).eq("is_active", true)
          .order("created_at").limit(10),
      ]);
      const err = (p.error || r.error)
        ? {
            source: p.error ? ("profiles" as const) : ("user_roles" as const),
            code: (p.error?.code ?? r.error?.code) as string | undefined,
            message: (p.error?.message ?? r.error?.message ?? "").slice(0, 200),
          }
        : null;
      const roles = ((r.data ?? []) as { role: UserRole }[]).map((x) => x.role);
      const result: ResolveResult = {
        profile: (p.data as Profile | null) ?? null,
        role: err ? null : pickEffectiveRole(roles),
        error: err,
      };
      setProfile(result.profile);
      setUserRole(result.role);
      setRoleError(result.error);
      return result;
    })();
    inflight.current = job;
    try {
      return await job;
    } finally {
      inflight.current = null;
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    const { data: { user: u }, error } = await sb.auth.getUser();
    if (error) {
      setRoleError({ source: "session", code: undefined, message: error.message });
      return;
    }
    if (u) await loadProfile(u.id);
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    const sb = getSupabase();
    if (sb) {
      try { await sb.auth.signOut(); } catch { /* sesi sudah tidak valid — lanjutkan keluar */ }
    }
    setUser(null);
    setProfile(null);
    setUserRole(null);
    setRoleError(null);
    window.location.href = "/";
  }, []);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      setReady(true);
      return;
    }
    let mounted = true;
    // Guard refresh token: sesi kedaluwarsa bersih → arahkan ke login, tanpa loop.
    const onSessionExpired = () => {
      if (!mounted) return;
      setUser(null);
      setProfile(null);
      setUserRole(null);
      setRoleError({ source: "session", message: "Sesi berakhir. Silakan masuk kembali." });
    };

    sb.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted) return;
      if (session?.user) {
        setUser(session.user);
        await loadProfile(session.user.id);
      }
      if (mounted) setReady(true);
    }).catch(() => {
      if (mounted) setReady(true);
    });

    const { data: sub } = sb.auth.onAuthStateChange(async (event, session) => {
      if (!mounted) return;
      if (event === "SIGNED_OUT" || (event === "INITIAL_SESSION" && !session)) {
        onSessionExpired();
        return;
      }
      if (session?.user) {
        setUser(session.user);
        await loadProfile(session.user.id);
        lastCheck.current = Date.now();
      }
    });

    // Saat tab kembali aktif: segarkan profil & role maksimal 1× per 5 menit.
    const onVisible = () => {
      if (!mounted || document.visibilityState !== "visible") return;
      if (Date.now() - lastCheck.current < 5 * 60 * 1000) return;
      lastCheck.current = Date.now();
      sb.auth.getSession().then(async ({ data: { session } }) => {
        if (mounted && session?.user) await loadProfile(session.user.id);
      }).catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      mounted = false;
      document.removeEventListener("visibilitychange", onVisible);
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const value: AuthState = useMemo(() => ({
    ready,
    envReady: envConfigured,
    user,
    profile,
    role: userRole,
    roleError,
    refreshProfile,
    signOut,
  }), [ready, user, profile, userRole, roleError, refreshProfile, signOut]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthCtx);
}

/**
 * Ambil role efektif pengguna yang sedang login (milik sendiri via RLS).
 * Mengembalikan error terpisah agar penyebab nyata tidak diledingkan.
 */
export async function fetchMyRole(): Promise<{
  role: UserRole | null;
  error: AuthQueryError | null;
}> {
  const sb = getSupabase();
  if (!sb) return { role: null, error: { source: "session", message: "Supabase belum dikonfigurasi." } };
  const { data: { user }, error: userErr } = await sb.auth.getUser();
  if (userErr || !user) {
    return { role: null, error: { source: "session", code: userErr?.code, message: userErr?.message ?? "Sesi tidak valid." } };
  }
  const { data, error } = await sb
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("created_at")
    .limit(10);
  if (error) {
    return { role: null, error: { source: "user_roles", code: (error as { code?: string }).code, message: error.message } };
  }
  const roles = ((data ?? []) as { role: UserRole }[]).map((x) => x.role);
  return { role: pickEffectiveRole(roles), error: null };
}

/** Pesan ramah-pengguna untuk error pengambilan profil/role setelah login. */
export function describeAuthError(err: AuthQueryError | null): string {
  if (!err) return "";
  const m = err.message.toLowerCase();
  if (err.source === "session") return `Sesi tidak valid: ${err.message}`;
  if (m.includes("permission denied") || err.code === "42501") {
    return "Server menolak pembacaan data profil/role (403 permission denied). Jalankan migration 005_fix_auth_login_rls.sql pada Supabase, lalu coba lagi.";
  }
  if (m.includes("schema cache") || m.includes("does not exist") || err.code === "42P01" || err.code === "42703") {
    return "Struktur tabel database belum lengkap (kolom/tabel tidak ditemukan). Jalankan supabase/INSTALL_LENGKAP.sql atau migration 005 pada SQL Editor Supabase.";
  }
  if (m.includes("jwt") || m.includes("token")) {
    return "Sesi autentikasi kedaluwarsa atau tidak sah. Masuk kembali; bila berulang, cek konfigurasi Supabase Auth.";
  }
  return `Gagal mengambil data peran (${err.source}${err.code ? `, kode ${err.code}` : ""}): ${err.message}`;
}
