"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserPlus, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button, Field, Input, Select, useToast } from "@/components/ui";
import { FacilitySelect } from "@/components/FacilitySelect";
import { ProfessionSelect } from "@/components/ProfessionSelect";
import { getSupabase, authEmailFor, dbErrorMessage, envConfigured } from "@/lib/supabase";
import { EMPLOYMENT_STATUS_OPTIONS, EDUCATION_OPTIONS, facilityTypeLabel } from "@/lib/constants";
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
    profession_id: "", facility_id: "", employment_status: "", education_level: "",
    str_number: "", str_issue_date: "", str_expiry_date: "",
    sip_number: "", sip_issue_date: "", sip_expiry_date: "",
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
    if (!(/[a-zA-Z]/.test(form.password) && /\d/.test(form.password))) return "Password minimal mengandung satu huruf dan satu angka.";
    if (form.password !== form.confirm) return "Konfirmasi password tidak cocok.";
    if (!form.full_name.trim()) return "Nama lengkap wajib diisi.";
    if (!/^\d{16}$/.test(form.nik)) return "NIK wajib 16 digit angka (sesuai KTP).";
    if (form.date_of_birth && new Date(form.date_of_birth) > new Date()) return "Tanggal lahir tidak boleh di masa depan.";
    if (!/^[0-9+()\-\s]{8,20}$/.test(form.phone.trim())) return "Nomor telepon wajib diisi (8-20 digit).";
    if (form.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contact_email.trim())) return "Format email kontak tidak valid.";
    if (!form.str_number.trim()) return "Nomor STR wajib diisi (Tenaga Medis/Tenaga Kesehatan wajib memiliki STR).";
    if (!form.profession_id) return "Pilih profesi (profesi kesehatan yang memiliki STR/SIP).";
    if (!form.facility_id) return "Pilih Puskesmas / fasilitas / tempat praktik Anda.";
    if (form.str_number.trim() && form.str_expiry_date && form.str_issue_date && form.str_expiry_date < form.str_issue_date) {
      return "Tanggal akhir STR tidak boleh sebelum tanggal terbit.";
    }
    if (form.sip_number.trim()) {
      if (!form.sip_expiry_date) return "Tanggal berakhir SIP wajib diisi (SIP berlaku maksimal 5 tahun).";
      if (form.sip_issue_date && form.sip_expiry_date < form.sip_issue_date) return "Tanggal berakhir SIP tidak boleh sebelum tanggal terbit.";
      if (form.sip_expiry_date < new Date().toISOString().slice(0, 10)) return "SIP yang diisi sudah lewat masa berlaku. Perbarui SIP Anda atau hubungi pengelola.";
    }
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

      // Pemeriksaan ketersediaan username/NIK SEBELUM signUp: Supabase Auth hanya
      // mengembalikan "Database error saving new user" saat trigger menolak data.
      const { data: taken, error: takenErr } = await sb.rpc("check_registration_available", { p_username: uname, p_nik: form.nik || null });
      if (takenErr) {
        // Pra-pemeriksaan gagal (mis. RPC belum ada) — registrasi tetap dicoba;
        // validasi lanjutan dilakukan trigger server.
        console.warn("check_registration_available tidak tersedia:", takenErr.message);
      } else if (taken) { setError(String(taken)); return; }

      const meta = {
        username: uname,
        full_name: form.full_name.trim(),
        nik: form.nik,
        gender: form.gender || null,
        place_of_birth: form.place_of_birth || null,
        date_of_birth: form.date_of_birth || null,
        address: form.address || null,
        phone: form.phone.trim() || null,
        contact_email: form.contact_email.trim() || null,
        profession_id: form.profession_id,
        facility_id: form.facility_id,
        employment_status: form.employment_status || null,
        education_level: form.education_level || null,
        str_number: form.str_number.trim() || null,
        str_issue_date: form.str_issue_date || null,
        str_expiry_date: form.str_expiry_date || null,
        sip_number: form.sip_number.trim() || null,
        sip_issue_date: form.sip_issue_date || null,
        sip_expiry_date: form.sip_expiry_date || null,
      };
      const { data, error: err } = await sb.auth.signUp({
        email: authEmailFor(uname),
        password: form.password,
        options: { data: meta },
      });
      if (err) { setError(dbErrorMessage(err)); return; }
      if (!data.session) {
        // Konfirmasi email aktif di proyek Supabase: akun DIBUAT (profil & role
        // sudah terbentuk oleh trigger) namun login menunggu konfirmasi.
        setError("Registrasi berhasil tersimpan, namun konfirmasi email AKTIF pada proyek Supabase Anda — akun belum bisa login sebelum dikonfirmasi. Nonaktifkan 'Confirm email' di Authentication → Providers (rekomendasi untuk username tanpa email), atau selesaikan konfirmasi melalui email.");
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
            Buat akun untuk Tenaga Medis dan Tenaga Kesehatan ber-STR/SIP — Puskesmas, Rumah Sakit, klinik, apotek, tempat praktik mandiri, atau balai kesehatan di Kabupaten Kutai Kartanegara.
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
                  <Input value={form.username} onChange={(e) => set("username", e.target.value)} placeholder="cth: budi.santoso" autoCapitalize="none" autoComplete="username" />
                </Field>
                <Field label="Nama Lengkap" required hint="Nama sesuai KTP/STR, beserta gelar.">
                  <Input value={form.full_name} onChange={(e) => set("full_name", e.target.value)} placeholder="Nama lengkap beserta gelar" autoComplete="name" />
                </Field>
                <Field label="Password" required hint="Minimal 8 karakter, mengandung huruf dan angka.">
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
                <Field label="NIK" required hint="16 digit sesuai KTP — dicek unik, tidak boleh ganda.">
                  <Input value={form.nik} onChange={(e) => set("nik", e.target.value.replace(/\D/g, "").slice(0, 16))} inputMode="numeric" autoComplete="off" />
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
                  <Input type="date" value={form.date_of_birth} onChange={(e) => set("date_of_birth", e.target.value)} max={new Date().toISOString().slice(0, 10)} />
                </Field>
                <Field label="Alamat">
                  <Input value={form.address} onChange={(e) => set("address", e.target.value)} placeholder="Alamat domisili" autoComplete="street-address" />
                </Field>
                <Field label="Nomor Telepon" required hint="Aktif WhatsApp/SMS — untuk notifikasi.">
                  <Input value={form.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" autoComplete="tel" placeholder="08xxxxxxxxxx" />
                </Field>
                <Field label="Email (kontak)">
                  <Input type="email" value={form.contact_email} onChange={(e) => set("contact_email", e.target.value)} placeholder="email aktif untuk komunikasi" autoComplete="email" />
                </Field>
                <Field label="Jenjang Pendidikan Terakhir">
                  <Select value={form.education_level} onChange={(e) => set("education_level", e.target.value)}>
                    <option value="">- Pilih -</option>
                    {EDUCATION_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                  </Select>
                </Field>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <p className="mb-3 text-sm font-bold text-[#0F2E4C]">3. Profesi & Fasilitas / Tempat Praktik</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Field label="Profesi (ber-STR/SIP)" required hint="Tenaga Medis atau Tenaga Kesehatan yang memiliki izin praktik." />
                  <ProfessionSelect value={form.profession_id} onChange={(v) => set("profession_id", v)} options={professions} required />
                </div>
                <div>
                  <Field
                    label="Puskesmas / Fasilitas / Tempat Praktik"
                    required
                    hint={form.facility_id
                      ? `Jenis: ${facilityTypeLabel(facilities.find((f) => f.id === form.facility_id)?.type ?? "")}`
                      : "32 Puskesmas Kukar, RS, klinik, apotek, praktik mandiri, balai kesehatan."}
                  />
                  <FacilitySelect value={form.facility_id} onChange={(v) => set("facility_id", v)} options={facilities} required />
                </div>
                <Field label="Status Kepegawaian">
                  <Select value={form.employment_status} onChange={(e) => set("employment_status", e.target.value)}>
                    <option value="">- Pilih -</option>
                    {EMPLOYMENT_STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                  </Select>
                </Field>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <p className="mb-3 text-sm font-bold text-[#0F2E4C]">4. Izin Registrasi & Praktik</p>
              <p className="mb-3 text-xs text-slate-500">
                STR berlaku seumur hidup bagi WNI (Permenkes 13/2025); SIP berlaku paling lama 5 tahun. Diisi sesuai dokumen — Operator memverifikasi salinannya saat pengajuan.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nomor STR" required hint="Nomor Surat Tanda Registrasi dari Konsil.">
                  <Input value={form.str_number} onChange={(e) => set("str_number", e.target.value.toUpperCase())} placeholder="cth: STR-123456789012" />
                </Field>
                <Field label="Tanggal Terbit STR">
                  <Input type="date" value={form.str_issue_date} onChange={(e) => set("str_issue_date", e.target.value)} />
                </Field>
                <Field label="Nomor SIP" hint="Kosongkan bila belum memiliki SIP saat mendaftar — lengkapi di Profil.">
                  <Input value={form.sip_number} onChange={(e) => set("sip_number", e.target.value.toUpperCase())} placeholder="Nomor Surat Izin Praktik" />
                </Field>
                <Field label="Tanggal Berakhir SIP">
                  <Input type="date" value={form.sip_expiry_date} onChange={(e) => set("sip_expiry_date", e.target.value)} />
                </Field>
                <Field label="Tanggal Terbit SIP">
                  <Input type="date" value={form.sip_issue_date} onChange={(e) => set("sip_issue_date", e.target.value)} />
                </Field>
              </div>
            </div>

            {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}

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
