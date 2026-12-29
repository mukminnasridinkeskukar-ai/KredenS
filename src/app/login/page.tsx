"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck, Eye, EyeOff, AlertCircle } from "lucide-react";
import { Button, Field, Input, useToast } from "@/components/ui";
import { getSupabase, authEmailFor, envConfigured } from "@/lib/supabase";
import { fetchMyRole, describeAuthError } from "@/lib/auth";
import { ROLE_HOME } from "@/lib/constants";

export default function LoginPage() {
  const router = useRouter();
  const { push } = useToast();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return; // cegah submit ulang via tombol Enter saat memproses
    setError("");
    if (!envConfigured) {
      setError("Supabase belum dikonfigurasi pada aplikasi ini. Atur NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY.");
      return;
    }
    const uname = username.trim().toLowerCase();
    if (!uname || !password) { setError("Masukkan username dan password."); return; }
    setLoading(true);
    try {
      const sb = getSupabase()!;
      const { error: err } = await sb.auth.signInWithPassword({
        email: authEmailFor(uname),
        password,
      });
      if (err) {
        setError(
          err.message.includes("Invalid login credentials")
            ? "Username atau password salah."
            : err.message.includes("Email not confirmed")
            ? "Akun belum dikonfirmasi. Hubungi PIC pengelola."
            : err.message.toLowerCase().includes("too many") || err.message.toLowerCase().includes("rate limit")
            ? "Percobaan login terlalu sering. Tunggu beberapa saat lalu coba lagi."
            : err.message
        );
        return;
      }
      // Ambil role efektif dari user_roles (milik sendiri via RLS).
      const { role, error } = await fetchMyRole();
      if (error) {
        // Jujur soal penyebab: kegagalan query ≠ akun tanpa role.
        setError(describeAuthError(error));
        return;
      }
      if (!role) {
        setError(
          "Login berhasil, namun tidak ada peran aktif untuk akun ini pada tabel user_roles. " +
          "Jika akun seharusnya menjadi Superadmin, jalankan migration 005_fix_auth_login_rls.sql " +
          "(bagian [F7]) atau supabase/buat_superadmin.sql di SQL Editor Supabase. " +
          "Untuk pengguna biasa: hubungi PIC/Superadmin Dinkes agar peran ditetapkan."
        );
        return;
      }
      push("Login berhasil. Mengalihkan...");
      router.replace(ROLE_HOME[role]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="hero-gradient hero-pattern flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 flex items-center justify-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="KREDENS" className="h-14 w-14" />
          <div>
            <p className="text-lg font-extrabold text-white">KREDENS <span className="text-[#C9A227]">Kukar</span></p>
            <p className="text-[11px] text-slate-300">Kredensial Tenaga Medis & Tenaga Kesehatan</p>
          </div>
        </Link>

        <div className="rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
          <h1 className="text-xl font-extrabold text-[#0F2E4C]">Masuk ke Sistem</h1>
          <p className="mt-1 text-sm text-slate-500">Login menggunakan <b>username</b> dan password Anda.</p>

          {!envConfigured && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              Konfigurasi Supabase belum diatur (environment variables). Lihat panduan deployment pada dokumentasi proyek.
            </div>
          )}

          <form onSubmit={submit} className="mt-5 space-y-4">
            <Field label="Username" required>
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="cth: budi.santoso"
                autoComplete="username"
                autoCapitalize="none"
              />
            </Field>
            <Field label="Password" required>
              <div className="relative">
                <Input
                  type={showPw ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password Anda"
                  autoComplete="current-password"
                />
                <button type="button" onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" aria-label="Lihat password">
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>

            {error && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</p>
            )}

            <Button type="submit" className="w-full" size="lg" loading={loading}>
              <ShieldCheck className="h-4 w-4" /> Login
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-500">
            Belum punya akun? <Link href="/register" className="font-bold text-teal-700 hover:underline">Registrasi Asesi</Link>
            {" • "}
            <Link href="/" className="font-bold text-slate-600 hover:underline">Beranda</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
