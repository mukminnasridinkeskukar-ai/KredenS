"use client";
import { RoleGuard } from "@/components/layout/RoleGuard";

export default function AsesorLayout({ children }: { children: React.ReactNode }) {
  return <RoleGuard allowed={["asesor"]}>{children}</RoleGuard>;
}
