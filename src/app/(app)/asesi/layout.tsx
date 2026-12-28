"use client";
import { DashboardShell } from "@/components/layout/DashboardShell";

export default function AsesiLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell allowedRoles={["asesi"]}>{children}</DashboardShell>;
}
