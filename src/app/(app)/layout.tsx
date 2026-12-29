"use client";
import { DashboardShell } from "@/components/layout/DashboardShell";

/**
 * Shell dashboard dirender DI SINI SAJA — satu kali untuk seluruh halaman (app).
 * Layout per-role membungkus halaman dengan RoleGuard (bukan DashboardShell):
 * layout App Router disarangkan, sehingga shell di dua level menghasilkan
 * header/sidebar/tombol ganda dan offset lebar ganda.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>;
}
