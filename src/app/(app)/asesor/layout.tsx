"use client";
import { DashboardShell } from "@/components/layout/DashboardShell";

export default function AsesorLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell allowedRoles={["asesor"]}>{children}</DashboardShell>;
}
