"use client";
import { RoleGuard } from "@/components/layout/RoleGuard";

export default function OperatorLayout({ children }: { children: React.ReactNode }) {
  return <RoleGuard allowed={["operator"]}>{children}</RoleGuard>;
}
