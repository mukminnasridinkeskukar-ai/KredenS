"use client";
import Link from "next/link";
import { AlertCircle, Eye } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { ROLE_LABEL, ROLE_HOME } from "@/lib/constants";
import type { UserRole } from "@/lib/types";
import { Spinner } from "@/components/ui";

/**
 * Guard tanpa chrome (sidebar/header) untuk layout per-role.
 *
 * PENTING: DashboardShell HANYA dirender satu kali oleh src/app/(app)/layout.tsx.
 * Layout per-role (superadmin/operator/kepala-puskesmas/asesor/asesi) membungkus
 * halamannya dengan RoleGuard — bukan DashboardShell — karena layout App Router
 * disarangkan: me-render DashboardShell di dua level menimbulkan header/sidebar
 * dan tombol notifikasi-profil-keluar GANDA serta offset lebar ganda.
 *
 * HIERARKI HAK AKSES:
 *  - Role lain hanya mengakses halaman rolenya sendiri.
 *  - SUPERADMIN memiliki kewenangan administratif penuh: dapat membuka SEMUA
 *    halaman (termasuk halaman role lain) untuk pengawasan/pengujian — MODE
 *    TINJAU. Role asli TIDAK diubah; keamanan data tetap dijamin RLS di
 *    sisi server (Superadmin melihat halaman tersebut dengan data sebatas
 *    kewenangan RLS-nya).
 */
export function RoleGuard({ allowed, children }: { allowed: UserRole[]; children: React.ReactNode }) {
  const { ready, role } = useAuth();

  if (!ready) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner label="Memeriksa hak akses..." />
      </div>
    );
  }

  // Superadmin: kewenangan penuh (mode tinjau bila halaman bukan miliknya).
  const isAdmin = role === "superadmin";
  const denied = !role || (!isAdmin && !allowed.includes(role));

  if (denied) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-3 text-lg font-bold text-rose-800">Akses Ditolak</h1>
          <p className="mt-2 text-sm text-rose-700">
            Halaman ini hanya dapat diakses oleh role: {allowed.map((r) => ROLE_LABEL[r]).join(", ")}.<br />
            {role ? <>Role Anda: <b>{ROLE_LABEL[role]}</b>.</> : "Role akun belum ditetapkan."}
          </p>
          <Link
            href={role ? ROLE_HOME[role] : "/login"}
            className="mt-4 inline-block rounded-lg bg-teal-700 px-5 py-2 text-sm font-bold text-white hover:bg-teal-800"
          >
            {role ? "Kembali ke Dashboard Saya" : "Ke Halaman Login"}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      {isAdmin && !allowed.includes("superadmin") && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800 no-print">
          <Eye className="h-4 w-4 shrink-0" />
          Mode Tinjau Superadmin — halaman ini milik {allowed.map((r) => ROLE_LABEL[r]).join(", ")}.
          Data tetap dibatasi hak akses server (RLS); perubahan yang memerlukan role khusus akan ditolak sistem.
        </div>
      )}
      {children}
    </>
  );
}
