"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabase, envConfigured } from "./supabase";
import type { Profile, UserRole } from "./types";

export interface AuthState {
  ready: boolean;
  envReady: boolean;
  user: User | null;
  profile: Profile | null;
  role: UserRole | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthCtx = createContext<AuthState>({
  ready: false,
  envReady: false,
  user: null,
  profile: null,
  role: null,
  refreshProfile: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(null);

  const loadProfile = useCallback(async (uid: string) => {
    const sb = getSupabase();
    if (!sb) return;
    const [{ data }, { data: roleRow }] = await Promise.all([
      sb.from("profiles").select("*").eq("id", uid).maybeSingle(),
      sb.from("user_roles").select("role").eq("user_id", uid).eq("is_active", true)
        .order("created_at").limit(1).maybeSingle(),
    ]);
    setProfile(data ? (data as Profile) : null);
    setUserRole((roleRow?.role as UserRole) ?? null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const sb = getSupabase();
    const { data: { user: u } } = await sb!.auth.getUser();
    if (u) await loadProfile(u.id);
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut();
    setUser(null);
    setProfile(null);
    setUserRole(null);
    window.location.href = "/";
  }, []);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      setReady(true);
      return;
    }
    let mounted = true;
    sb.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted) return;
      if (session?.user) {
        setUser(session.user);
        await loadProfile(session.user.id);
      }
      if (mounted) setReady(true);
    });
    const { data: sub } = sb.auth.onAuthStateChange(async (event, session) => {
      if (!mounted) return;
      if (session?.user) {
        setUser(session.user);
        await loadProfile(session.user.id);
      } else {
        setUser(null);
        setProfile(null);
      }
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const value: AuthState = {
    ready,
    envReady: envConfigured,
    user,
    profile,
    role: userRole,
    refreshProfile,
    signOut,
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthCtx);
}

/** Ambil role aktual dari tabel user_roles (RLS hanya menampilkan milik sendiri). */
export async function fetchMyRole(): Promise<UserRole | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data } = await sb
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  return (data?.role as UserRole) ?? null;
}
