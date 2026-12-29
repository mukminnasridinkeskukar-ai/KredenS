"use client";
import { RoleGuard } from "@/components/layout/RoleGuard";

export default function AsesiLayout({ children }: { children: React.ReactNode }) {
  return <RoleGuard allowed={["asesi"]}>{children}</RoleGuard>;
}
