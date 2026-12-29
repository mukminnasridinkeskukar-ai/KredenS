"use client";
import { RoleGuard } from "@/components/layout/RoleGuard";

export default function SuperadminLayout({ children }: { children: React.ReactNode }) {
  return <RoleGuard allowed={["superadmin"]}>{children}</RoleGuard>;
}
