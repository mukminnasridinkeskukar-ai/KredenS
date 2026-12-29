"use client";
import { useEffect, useState } from "react";
import { KeyRound, Save, UserCircle2 } from "lucide-react";
import { PageHeader, Card, Field, Input, Button, useToast, Spinner } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase, dbErrorMessage } from "@/lib/supabase";
import { ROLE_LABEL } from "@/lib/constants";
import { fetchMyRole } from "@/lib/auth";

export default function ProfilPage() {
  const { user, profile, refreshProfile } = useAuth();
  const { push } = useToast();
  const [role, setRole] = useState<string | null>(null);
  const [form, setForm] = useState({ full_name: "", phone: "", email: "", address: "" });
  const [pw, setPw] = useState({ baru: "", konfirmasi: "" });
  const [saving, setSaving] = useState(false);
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    if (profile) {
      setForm({
        full_name: profile.full_name ?? "",
        phone: profile.phone ?? "",
        email: profile.email ?? "",
        address: profile.address ?? "",
      });
    }
    fetchMyRole().then((r) => setRole(r.role));
  }, [profile]);

  async function save() {
    setSaving(true);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.from("profiles").update({
        full_name: form.full_name, phone: form.phone, email: form.email, address: form.address,
      }).eq("id", user!.id);
      if (error) { push(dbErrorMessage(error), "error"); return; }
      await refreshProfile();
      push("Profil berhasil disimpan.");
    } finally {
      setSaving(false);
    }
  }

  async function changePassword() {
    if (pw.baru.length < 8) { push("Password minimal 8 karakter.", "error"); return; }
    if (pw.baru !== pw.konfirmasi) { push("Konfirmasi password tidak cocok.", "error"); return; }
    setChanging(true);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.auth.updateUser({ password: pw.baru });
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push("Password berhasil diubah.");
      setPw({ baru: "", konfirmasi: "" });
    } finally {
      setChanging(false);
    }
  }

  if (!user || !profile) return <Spinner label="Memuat profil..." />;

  return (
    <div className="space-y-5">
      <PageHeader title="Profil Saya" subtitle={`Role: ${role ? ROLE_LABEL[role as keyof typeof ROLE_LABEL] : "-"} • Username: ${profile.username}`} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-700/10 text-teal-700">
              <UserCircle2 className="h-7 w-7" />
            </div>
            <div>
              <p className="font-bold text-[#0F2E4C]">{profile.full_name}</p>
              <p className="text-xs text-slate-500">{profile.username} • NIK: {profile.nik ?? "-"}</p>
            </div>
          </div>
          <div className="space-y-4">
            <Field label="Nama Lengkap"><Input value={form.full_name} onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))} /></Field>
            <Field label="Nomor Telepon"><Input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} /></Field>
            <Field label="Email Kontak"><Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} /></Field>
            <Field label="Alamat"><Input value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} /></Field>
            <Button onClick={save} loading={saving}><Save className="h-4 w-4" /> Simpan Perubahan</Button>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="flex items-center gap-2 font-bold text-[#0F2E4C]"><KeyRound className="h-4 w-4 text-teal-700" /> Ubah Password</h3>
          <p className="mt-1 text-xs text-slate-500">Password disimpan terenkripsi oleh Supabase Auth dan tidak dapat dilihat oleh siapa pun.</p>
          <div className="mt-4 space-y-4">
            <Field label="Password Baru" required hint="Minimal 8 karakter">
              <Input type="password" value={pw.baru} onChange={(e) => setPw((p) => ({ ...p, baru: e.target.value }))} autoComplete="new-password" />
            </Field>
            <Field label="Konfirmasi Password Baru" required>
              <Input type="password" value={pw.konfirmasi} onChange={(e) => setPw((p) => ({ ...p, konfirmasi: e.target.value }))} autoComplete="new-password" />
            </Field>
            <Button onClick={changePassword} loading={changing} variant="secondary">Ganti Password</Button>
          </div>
          <div className="mt-6 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
            <b>Keamanan akun:</b> keluar dari perangkat bersama setelah selesai menggunakan, dan ganti password
            secara berkala. Jika akun Anda direset oleh Superadmin, segera ganti password sementara melalui halaman ini.
          </div>
        </Card>
      </div>
    </div>
  );
}
