"use client";
import { DashboardShell } from "@/components/layout/DashboardShell";

export default function SuperadminLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell allowedRoles={["superadmin"]}>{children}</DashboardShell>;
}
