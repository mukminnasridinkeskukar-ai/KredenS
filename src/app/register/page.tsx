"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserPlus, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button, Field, Input, Select, useToast } from "@/components/ui";
import { getSupabase, authEmailFor, dbErrorMessage, envConfigured } from "@/lib/supabase";
import { EMPLOYMENT_STATUS_OPTIONS } from "@/lib/constants";
import type { Facility, Profession } from "@/lib/types";

export default function RegisterPage() {
  const router = useRouter();
  const { push } = useToast();
  const [professions, setProfessions] = useState<Profession[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [form, setForm] = useState({
    username: "", password: "", confirm: "",
    full_name: "", nik: "", gender: "", place_of_birth: "", date_of_birth: "",
    address: "", phone: "", contact_email: "",
    profession_id: "", facility_id: "", employment_status: "",
    str_number: "", str_expiry_date: "",
  });

  function set(k: string, v: string) { setForm((f) => ({ ...f, [k]: v })); }

  useEffect(() => {
    if (!envConfigured) return;
    const sb = getSupabase()!;
    sb.from("professions").select("*").eq("is_active", true).order("name").then(({ data }) => { if (data) setProfessions(data as Profession[]); });
    sb.from("facilities").select("*").eq("is_active", true).order("name").then(({ data }) => { if (data) setFacilities(data as Facility[]); });
  }, []);

  function validate(): string {
    const uname = form.username.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,30}$/.test(uname)) return "Username wajib 3-30 karakter: huruf kecil, angka, titik, garis bawah, atau strip.";
    if (form.password.length < 8) return "Password minimal 8 karakter.";
    if (form.password !== form.confirm) return "Konfirmasi password tidak cocok.";
    if (!form.full_name.trim()) return "Nama lengkap wajib diisi.";
    if (form.nik && !/^\d{16}$/.test(form.nik)) return "NIK harus 16 digit angka.";
    if (!form.profession_id) return "Pilih profesi.";
    if (!form.facility_id) return "Pilih fasilitas kesehatan (Puskesmas) tempat bertugas.";
    return "";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const v = validate();
    if (v) { setError(v); return; }
    if (!envConfigured) { setError("Supabase belum dikonfigurasi pada aplikasi ini."); return; }
    setLoading(true);
    try {
      const sb = getSupabase()!;
      const uname = form.username.trim().toLowerCase();
      const meta = {
        username: uname,
        full_name: form.full_name.trim(),
        role: "asesi",
        nik: form.nik || null,
        gender: form.gender || null,
        place_of_birth: form.place_of_birth || null,
        date_of_birth: form.date_of_birth || null,
        address: form.address || null,
        phone: form.phone || null,
        contact_email: form.contact_email || null,
        profession_id: form.profession_id,
        facility_id: form.facility_id,
        employment_status: form.employment_status || null,
        str_number: form.str_number || null,
        str_expiry_date: form.str_expiry_date || null,
      };
      const { data, error: err } = await sb.auth.signUp({
        email: authEmailFor(uname),
        password: form.password,
        options: { data: meta },
      });
      if (err) { setError(dbErrorMessage(err)); return; }
      if (!data.session) {
        setError("Registrasi terkirim namun konfirmasi email diaktifkan pada proyek Supabase Anda. Nonaktifkan 'Confirm email' di Auth Providers atau selesaikan konfirmasi melalui email.");
        return;
      }
      setDone(true);
      push("Registrasi berhasil! Selamat datang di KREDENS Kukar.");
      setTimeout(() => router.replace("/asesi"), 1200);
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="hero-gradient hero-pattern flex min-h-screen items-center justify-center px-4">
        <div className="max-w-md rounded-2xl bg-white p-8 text-center shadow-2xl">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
          <h1 className="mt-4 text-xl font-extrabold text-[#0F2E4C]">Registrasi Berhasil</h1>
          <p className="mt-2 text-sm text-slate-600">
            Akun Asesi Anda telah dibuat. Mengalihkan ke dashboard untuk melengkapi profil dan mengajukan kredensial.
          </p>
          <Link href="/asesi" className="mt-5 inline-block rounded-lg bg-teal-700 px-6 py-2.5 text-sm font-bold text-white">Buka Dashboard</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="hero-gradient hero-pattern min-h-screen px-4 py-10">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="mb-6 flex items-center justify-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="KREDENS" className="h-12 w-12" />
          <div>
            <p className="text-lg font-extrabold text-white">KREDENS <span className="text-[#C9A227]">Kukar</span></p>
            <p className="text-[11px] text-slate-300">Dinas Kesehatan Kabupaten Kutai Kartanegara</p>
          </div>
        </Link>

        <div className="rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
          <h1 className="flex items-center gap-2 text-xl font-extrabold text-[#0F2E4C]">
            <UserPlus className="h-5 w-5 text-teal-700" /> Registrasi Asesi
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Buat akun untuk Tenaga Medis dan Tenaga Kesehatan di lingkungan Puskesmas Kabupaten Kutai Kartanegara.
          </p>

          {!envConfigured && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              Supabase belum dikonfigurasi. Registrasi membutuhkan koneksi backend Supabase — lihat dokumentasi deployment.
            </div>
          )}

          <form onSubmit={submit} className="mt-6 space-y-6">
            <div className="rounded-xl border border-slate-200 p-4">
              <p className="mb-3 text-sm font-bold text-[#0F2E4C]">1. Akun Login</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Username" required hint="Huruf kecil/angka, 3-30 karakter. Digunakan untuk login.">
                  <Input value={form.username} onChange={(e) => set("username", e.target.value)} placeholder="cth: budi.santoso" autoCapitalize="none" />
                </Field>
                <Field label="Nama Lengkap" required>
                  <Input value={form.full_name} onChange={(e) => set("full_name", e.target.value)} placeholder="Nama lengkap beserta gelar" />
                </Field>
                <Field label="Password" required hint="Minimal 8 karakter. Tidak pernah disimpan dalam bentuk plaintext.">
                  <Input type="password" value={form.password} onChange={(e) => set("password", e.target.value)} autoComplete="new-password" />
                </Field>
                <Field label="Konfirmasi Password" required>
                  <Input type="password" value={form.confirm} onChange={(e) => set("confirm", e.target.value)} autoComplete="new-password" />
                </Field>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <p className="mb-3 text-sm font-bold text-[#0F2E4C]">2. Data Pribadi</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="NIK" hint="16 digit">
                  <Input value={form.nik} onChange={(e) => set("nik", e.target.value.replace(/\D/g, "").slice(0, 16))} inputMode="numeric" />
                </Field>
                <Field label="Jenis Kelamin">
                  <Select value={form.gender} onChange={(e) => set("gender", e.target.value)}>
                    <option value="">- Pilih -</option>
                    <option value="L">Laki-laki</option>
                    <option value="P">Perempuan</option>
                  </Select>
                </Field>
                <Field label="Tempat Lahir">
                  <Input value={form.place_of_birth} onChange={(e) => set("place_of_birth", e.target.value)} />
                </Field>
                <Field label="Tanggal Lahir">
                  <Input type="date" value={form.date_of_birth} onChange={(e) => set("date_of_birth", e.target.value)} />
                </Field>
                <Field label="Alamat">
                  <Input value={form.address} onChange={(e) => set("address", e.target.value)} placeholder="Alamat domisili" />
                </Field>
                <Field label="Nomor Telepon">
                  <Input value={form.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" />
                </Field>
                <Field label="Email (kontak)">
                  <Input type="email" value={form.contact_email} onChange={(e) => set("contact_email", e.target.value)} placeholder="email aktif untuk komunikasi" />
                </Field>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <p className="mb-3 text-sm font-bold text-[#0F2E4C]">3. Profesi & Fasilitas</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Profesi" required>
                  <Select value={form.profession_id} onChange={(e) => set("profession_id", e.target.value)}>
                    <option value="">- Pilih Profesi -</option>
                    {professions.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Fasilitas Kesehatan" required>
                  <Select value={form.facility_id} onChange={(e) => set("facility_id", e.target.value)}>
                    <option value="">- Pilih Puskesmas / Fasilitas -</option>
                    {facilities.map((f) => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Status Kepegawaian">
                  <Select value={form.employment_status} onChange={(e) => set("employment_status", e.target.value)}>
                    <option value="">- Pilih -</option>
                    {EMPLOYMENT_STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                  </Select>
                </Field>
                <Field label="Nomor STR">
                  <Input value={form.str_number} onChange={(e) => set("str_number", e.target.value)} placeholder="Nomor Surat Tanda Registrasi" />
                </Field>
                <Field label="Tanggal Akhir STR" hint="STR WNI kini berlaku seumur hidup (Permenkes 13/2025) — isi bila tersedia pada STR lama">
                  <Input type="date" value={form.str_expiry_date} onChange={(e) => set("str_expiry_date", e.target.value)} />
                </Field>
              </div>
            </div>

            {error && <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-500">
                Dengan mendaftar, Anda menyetujui pengelolaan data pribadi sesuai ketentuan perlindungan data yang berlaku.
              </p>
              <div className="flex gap-2">
                <Link href="/" className="inline-flex items-center rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">Batal</Link>
                <Button type="submit" size="lg" loading={loading}>Daftar Sekarang</Button>
              </div>
            </div>
          </form>

          <p className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
            Sudah punya akun? <Link href="/login" className="font-bold text-teal-700 hover:underline">Login</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
