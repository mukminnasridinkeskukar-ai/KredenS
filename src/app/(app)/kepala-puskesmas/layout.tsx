"use client";
import { RoleGuard } from "@/components/layout/RoleGuard";

export default function KepalaPuskesmasLayout({ children }: { children: React.ReactNode }) {
  return <RoleGuard allowed={["kepala_puskesmas"]}>{children}</RoleGuard>;
}
