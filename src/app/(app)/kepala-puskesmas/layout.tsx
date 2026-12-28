"use client";
import { DashboardShell } from "@/components/layout/DashboardShell";

export default function KepalaPuskesmasLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell allowedRoles={["kepala_puskesmas"]}>{children}</DashboardShell>;
}
