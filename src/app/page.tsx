"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck, Users, Building2, ClipboardCheck, FileSignature, RefreshCcw,
  ArrowRight, CalendarDays, Megaphone, Scale, Phone, Mail, MapPin, Landmark,
  ChevronDown,
} from "lucide-react";
import { SplashScreen } from "@/components/SplashScreen";
import { InstallButton } from "@/components/InstallButton";
import { APP_ORG } from "@/lib/constants";
import { FLOW_STEPS, REQUIREMENTS } from "@/lib/constants";
import type { Announcement, Facility, Regulation, Schedule } from "@/lib/types";
import { fmtDate, fmtDateTime } from "@/lib/utils";
import { getSupabase, envConfigured } from "@/lib/supabase";

// Fallback regulasi terverifikasi (ditampilkan bila database belum terhubung)
const FALLBACK_REGULATIONS: Regulation[] = [
  { id: "1", number: "UU No. 17 Tahun 2023", title: "Undang-Undang Nomor 17 Tahun 2023 tentang Kesehatan", year: 2023, category: "undang_undang", status: "berlaku", is_featured: true, summary: null, relevance: null, source_url: "https://peraturan.bpk.go.id/Details/258028/uu-no-17-tahun-2023", official_source: "JDIH BPK RI", notes: null },
  { id: "2", number: "PP No. 28 Tahun 2024", title: "Peraturan Pemerintah Nomor 28 Tahun 2024 tentang Peraturan Pelaksanaan UU No. 17 Tahun 2023 tentang Kesehatan", year: 2024, category: "peraturan_pemerintah", status: "berlaku", is_featured: true, summary: null, relevance: null, source_url: "https://peraturan.bpk.go.id/Details/294077/pp-no-28-tahun-2024", official_source: "JDIH BPK RI", notes: null },
  { id: "3", number: "Permenkes No. 19 Tahun 2024", title: "Peraturan Menteri Kesehatan Nomor 19 Tahun 2024 tentang Penyelenggaraan Puskesmas", year: 2024, category: "permenkes", status: "berlaku", is_featured: true, summary: null, relevance: null, source_url: "https://jdih.kemkes.go.id/documents/peraturan-menteri-kesehatan-nomor-19-tahun-2024", official_source: "JDIH Kemenkes", notes: null },
  { id: "4", number: "Permenkes No. 13 Tahun 2025", title: "Peraturan Menteri Kesehatan Nomor 13 Tahun 2025 tentang Pengelolaan Sumber Daya Manusia Kesehatan", year: 2025, category: "permenkes", status: "berlaku", is_featured: true, summary: null, relevance: null, source_url: "https://jdih.kemkes.go.id/documents/peraturan-menteri-kesehatan-nomor-13-tahun-2025", official_source: "JDIH Kemenkes", notes: null },
];

const REG_CATEGORY_LABEL: Record<string, string> = {
  undang_undang: "Undang-Undang",
  peraturan_pemerintah: "Peraturan Pemerintah",
  permenkes: "Permenkes",
  kmk: "KMK",
  lainnya: "Lainnya",
};

export default function LandingPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [regulations, setRegulations] = useState<Regulation[]>(FALLBACK_REGULATIONS);
  const [pic, setPic] = useState<{ name: string; role: string; phone: string; email: string; unit: string }[]>([
    { name: "Tim Pengelola KREDENS", role: "PIC Kredensial", phone: "0541-XXXXXXX", email: "dinkes@kukarkab.go.id", unit: "Bidang Pelayanan Kesehatan - Dinas Kesehatan Kutai Kartanegara" },
  ]);
  const [facilityCount, setFacilityCount] = useState<number | null>(null);

  useEffect(() => {
    if (!envConfigured) return;
    const sb = getSupabase()!;
    sb.from("announcements").select("*").eq("is_published", true)
      .order("is_pinned", { ascending: false }).order("publish_at", { ascending: false }).limit(4)
      .then(({ data }) => { if (data) setAnnouncements(data as Announcement[]); });
    // Jadwal mendekat (bukan jadwal lama) — tampil pertama di landing
    sb.from("schedules").select("*").eq("audience", "publik").neq("status", "dibatalkan")
      .gte("start_time", new Date().toISOString())
      .order("start_time", { ascending: true }).limit(4)
      .then(({ data }) => { if (data) setSchedules(data as Schedule[]); });
    // Hanya regulasi berlaku & ditampilkan
    sb.from("regulations").select("*").eq("status", "berlaku").eq("is_featured", true)
      .order("year", { ascending: false })
      .then(({ data }) => { if (data && data.length) setRegulations(data as Regulation[]); });
    sb.from("system_settings").select("value").eq("key", "pic_info").maybeSingle()
      .then(({ data }) => {
        const items = (data?.value as { items?: typeof pic })?.items;
        if (items?.length) setPic(items);
      });
    sb.from("facilities").select("id", { count: "exact", head: true })
      .then(({ count }) => { if (count !== null) setFacilityCount(count); });
  }, []);

  return (
    <div className="min-h-screen bg-[#F6F9FB]">
      <SplashScreen />

      {/* ===== Header ===== */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B3B5C]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt="Logo KREDENS" className="h-10 w-10 rounded-lg bg-white/10 p-0.5" />
            <div className="hidden xs:block sm:block">
              <p className="text-sm font-extrabold tracking-wide text-white">KREDENS <span className="text-[#C9A227]">Kukar</span></p>
              <p className="text-[10px] text-slate-300">Dinas Kesehatan Kutai Kartanegara</p>
            </div>
          </Link>
          <nav className="flex items-center gap-2">
            <Link href="/register" className="rounded-lg border border-teal-400/60 px-3.5 py-2 text-xs font-bold text-teal-100 transition hover:bg-teal-500/10 sm:text-sm">
              REGISTRASI
            </Link>
            <Link href="/login" className="rounded-lg bg-white px-3.5 py-2 text-xs font-bold text-[#0B3B5C] transition hover:bg-slate-100 sm:text-sm">
              LOGIN
            </Link>
            <Link href="/pic" className="rounded-lg bg-[#C9A227] px-3.5 py-2 text-xs font-bold text-[#0B3B5C] transition hover:bg-[#e0b62e] sm:text-sm">
              PIC
            </Link>
          </nav>
        </div>
      </header>

      {/* ===== Hero ===== */}
      <section className="hero-gradient hero-pattern relative overflow-hidden">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:py-20 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div className="animate-fadeup">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-400/10 px-3.5 py-1.5 text-xs font-semibold text-teal-200">
              <Landmark className="h-3.5 w-3.5" /> Pemerintah Kabupaten Kutai Kartanegara
            </div>
            <h1 className="text-3xl font-extrabold leading-tight text-white sm:text-4xl lg:text-[2.75rem]">
              Kredensial Tenaga Medis &<br />Tenaga Kesehatan <span className="text-[#C9A227]">Kukar</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Platform digital resmi Dinas Kesehatan Kabupaten Kutai Kartanegara untuk pengajuan, pemeriksaan,
              penilaian, penetapan, pemantauan, dan evaluasi kewenangan klinis Tenaga Medis dan Tenaga Kesehatan
              di lingkungan Fasilitas Pelayanan Kesehatan — berdasarkan UU No. 17/2023, PP No. 28/2024, dan
              Permenkes No. 13/2025.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/register" className="inline-flex items-center gap-2 rounded-lg bg-[#C9A227] px-6 py-3 text-sm font-bold text-[#0B3B5C] transition hover:bg-[#e0b62e]">
                Mulai Registrasi Asesi <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/login" className="inline-flex items-center gap-2 rounded-lg border border-white/25 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/10">
                Masuk ke Sistem
              </Link>
              <InstallButton variant="outline" label="Install KREDENS" />
            </div>
            <div className="mt-8 grid max-w-lg grid-cols-3 gap-4">
              {[
                { v: facilityCount ?? "32", l: "Puskesmas Terlayani" },
                { v: "5", l: "Tahun Masa Berlaku KK" },
                { v: "18", l: "Tahapan Terpantau" },
              ].map((s) => (
                <div key={s.l} className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                  <p className="text-xl font-extrabold text-[#C9A227]">{s.v}</p>
                  <p className="text-[11px] text-slate-300">{s.l}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="relative hidden lg:block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt="KREDENS Kukar" className="mx-auto w-64 opacity-90 drop-shadow-2xl splash-logo" />
          </div>
        </div>
      </section>

      {/* ===== Tentang & Manfaat ===== */}
      <section id="tentang" className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-center text-2xl font-extrabold text-[#0F2E4C]">Apa itu Kredensial?</h2>
        <p className="mx-auto mt-3 max-w-3xl text-center text-sm leading-relaxed text-slate-600">
          Sesuai <b>Permenkes No. 13 Tahun 2025 Pasal 1 angka 21</b>, kredensial adalah
          <i> “proses evaluasi terhadap Tenaga Medis atau Tenaga Kesehatan tertentu untuk menentukan kelayakan
          diberikan kewenangan klinis.”</i> <b>Pasal 176</b> menegaskan kewenangan klinis diberikan setelah
          melalui proses kredensial, dan <b>Pasal 178</b> menetapkan kredensial di Puskesmas diselenggarakan oleh
          Tim Ad hoc Kredensial Dinas Kesehatan Kabupaten/Kota.
        </p>
        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: <ShieldCheck className="h-6 w-6" />, t: "Penjaminan Mutu", d: "Menjamin tenaga yang memberikan pelayanan berkompeten sesuai kualifikasi dan STR/SIP yang sah." },
            { icon: <Users className="h-6 w-6" />, t: "Perlindungan Pasien", d: "Kewenangan klinis hanya diberikan kepada tenaga yang terbukti layak, berdampak langsung pada keselamatan pasien." },
            { icon: <Building2 className="h-6 w-6" />, t: "Tata Kelola Fasyankes", d: "Digitalisasi kewenangan klinis di seluruh Puskesmas Kutai Kartanegara secara terpusat dan terdokumentasi." },
            { icon: <RefreshCcw className="h-6 w-6" />, t: "Rekredensial 5 Tahun", d: "Masa berlaku kewenangan klinis 5 tahun dengan pemantauan logbook dan pengingat rekredensial otomatis." },
          ].map((c) => (
            <div key={c.t} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-700/10 text-teal-700">{c.icon}</div>
              <h3 className="mt-3.5 font-bold text-[#0F2E4C]">{c.t}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{c.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ===== Alur Proses ===== */}
      <section id="alur" className="bg-white py-14">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center text-2xl font-extrabold text-[#0F2E4C]">Alur Proses Kredensial</h2>
          <p className="mx-auto mt-2 max-w-2xl text-center text-sm text-slate-500">
            18 tahapan terpantau — dari registrasi hingga pengingat rekredensial, seluruh proses terdokumentasi dengan jejak audit.
          </p>
          <div className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {FLOW_STEPS.map((s, i) => (
              <div key={i} className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">{i + 1}</span>
                <p className="text-xs leading-relaxed text-slate-700">{s}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===== Persyaratan ===== */}
      <section id="persyaratan" className="mx-auto max-w-6xl px-4 py-14">
        <div className="rounded-2xl border border-teal-700/20 bg-gradient-to-br from-teal-50 to-white p-6 sm:p-8">
          <h2 className="text-xl font-extrabold text-[#0F2E4C] sm:text-2xl">Persyaratan Pengajuan</h2>
          <p className="mt-1.5 text-sm text-slate-500">Dokumen yang wajib disiapkan Asesi sebelum membuat pengajuan (unggah format PDF/JPG maks 10 MB per berkas):</p>
          <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
            {REQUIREMENTS.map((r) => (
              <li key={r} className="flex items-start gap-2.5 rounded-lg bg-white p-3 text-sm text-slate-700 shadow-sm">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" /> {r}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ===== Jadwal & Pengumuman ===== */}
      <section id="jadwal" className="bg-white py-14">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 lg:grid-cols-2">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#0F2E4C]">
              <CalendarDays className="h-5 w-5 text-teal-700" /> Jadwal
            </h2>
            <div className="mt-4 space-y-3">
              {schedules.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-400">
                  Belum ada jadwal publik yang dipublikasikan. Jadwal akan tampil di sini dan di dashboard Asesi.
                </p>
              ) : schedules.map((s) => (
                <div key={s.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-[#0F2E4C]">{s.title}</p>
                    <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700">{s.type.replace(/_/g, " ")}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{fmtDateTime(s.start_time)}{s.location ? ` • ${s.location}` : ""}</p>
                  {s.description && <p className="mt-1.5 text-xs text-slate-600">{s.description}</p>}
                </div>
              ))}
            </div>
          </div>
          <div>
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#0F2E4C]">
              <Megaphone className="h-5 w-5 text-teal-700" /> Pengumuman
            </h2>
            <div className="mt-4 space-y-3">
              {announcements.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-400">
                  Belum ada pengumuman. Cek kembali halaman ini untuk informasi terbaru.
                </p>
              ) : announcements.map((a) => (
                <div key={a.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-[#0F2E4C]">{a.title}</p>
                    {a.is_pinned && <span className="rounded-full bg-[#C9A227]/15 px-2.5 py-0.5 text-xs font-semibold text-[#9A7A14]">Penting</span>}
                  </div>
                  <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-600">{a.body}</p>
                  <p className="mt-2 text-[10px] text-slate-400">{fmtDate(a.publish_at)}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ===== Regulasi ===== */}
      <section id="regulasi" className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="flex items-center justify-center gap-2 text-center text-2xl font-extrabold text-[#0F2E4C]">
          <Scale className="h-5 w-5 text-teal-700" /> Regulasi yang Berlaku
        </h2>
        <p className="mx-auto mt-2 max-w-3xl text-center text-sm text-slate-500">
          Dasar hukum kredensial dan kewenangan klinis — diverifikasi melalui JDIH Kementerian Kesehatan dan JDIH BPK RI.
          Nomor pasal dikutip sesuai teks resmi peraturan.
        </p>
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          {regulations.map((r) => (
            <a key={r.id} href={r.source_url ?? "#"} target="_blank" rel="noopener noreferrer"
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-teal-500 hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-teal-700">{r.number}</p>
                  <h3 className="mt-1 text-sm font-bold leading-snug text-[#0F2E4C]">{r.title}</h3>
                </div>
                <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                  {r.status === "berlaku" ? "BERLAKU" : r.status === "perlu_verifikasi" ? "PERLU VERIFIKASI" : "TIDAK BERLAKU"}
                </span>
              </div>
              {r.relevance && (
                <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-slate-500">{r.relevance}</p>
              )}
              <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400">
                Sumber resmi: {r.official_source ?? "-"} • {r.year}
                <ChevronDown className="h-3 w-3 -rotate-90 transition group-hover:translate-x-0.5 group-hover:text-teal-600" />
              </p>
            </a>
          ))}
        </div>
        <p className="mt-5 text-center text-[11px] text-slate-400">
          Pengaturan kredensial pada Rumah Sakit (Permenkes 13/2025 Pasal 177) berbeda dengan Puskesmas (Pasal 178).
          Platform ini menerapkan alur Puskesmas sesuai kewenangan Dinas Kesehatan Kabupaten Kutai Kartanegara.
        </p>
      </section>

      {/* ===== Panduan Asesi ===== */}
      <section id="panduan" className="bg-white py-14">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center text-2xl font-extrabold text-[#0F2E4C]">Panduan bagi Asesi</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { n: 1, t: "Registrasi", d: "Klik tombol REGISTRASI, buat username & password sendiri, lengkapi data profil, profesi, fasilitas kesehatan, dan STR." },
              { n: 2, t: "Lengkapi Profil", d: "Masuk ke menu Profil, periksa NIK, pendidikan, SIP, dan unggah foto profil. Data STR otomatis tercatat." },
              { n: 3, t: "Ajukan Kredensial", d: "Menu Pengajuan Kredensial → Buat Pengajuan → pilih jenis (kredensial awal / rekredensial) → unggah dokumen → kirim." },
              { n: 4, t: "Pantau Proses", d: "Pantau status di Dashboard & Kredensialing. Setelah disetujui, rincian kewenangan klinis dan surat penugasan dapat diunduh." },
            ].map((s) => (
              <div key={s.n} className="relative rounded-2xl border border-slate-200 bg-slate-50/60 p-5">
                <span className="absolute -top-3 left-5 flex h-8 w-8 items-center justify-center rounded-full bg-teal-700 text-sm font-bold text-white shadow">{s.n}</span>
                <h3 className="mt-3 font-bold text-[#0F2E4C]">{s.t}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{s.d}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800">
            <b>Catatan:</b> gunakan <b>username</b> (bukan email) saat login. Password dibuat sendiri saat registrasi dan
            tidak dapat dilihat oleh siapa pun, termasuk pengelola. Jika password hilang, hubungi PIC untuk
            pengaturan ulang yang aman (password sementara sekali pakai).
          </div>
        </div>
      </section>

      {/* ===== PIC ===== */}
      <section id="pic" className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-center text-2xl font-extrabold text-[#0F2E4C]">PIC / Kontak Pengelola</h2>
        <div className="mx-auto mt-7 grid max-w-3xl gap-4">
          {pic.map((p, i) => (
            <div key={i} className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="font-bold text-[#0F2E4C]">{p.name}</p>
              <p className="text-xs font-semibold text-teal-700">{p.role} • {p.unit}</p>
              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-teal-600" /> {p.phone}</span>
                <span className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-teal-600" /> {p.email}</span>
                <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-teal-600" /> {APP_ORG}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ===== Footer ===== */}
      <footer className="bg-[#0B3B5C] py-10 text-slate-300">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="KREDENS" className="h-12 w-12 rounded-lg bg-white/10 p-1" />
          <p className="text-sm font-bold text-white">KREDENS Kukar</p>
          <p className="max-w-md text-xs leading-relaxed text-slate-400">
            {APP_ORG} — Jl. Cut Nyak Dien No.33, Kel. Melayu, Kec. Tenggarong, Kab. Kutai Kartanegara, Kalimantan Timur 75513
          </p>
          <InstallButton variant="gold" label="Install KREDENS" />
          <p className="text-[11px] text-slate-500">© {new Date().getFullYear()} Dinas Kesehatan Kabupaten Kutai Kartanegara. Seluruh hak cipta dilindungi.</p>
        </div>
      </footer>
    </div>
  );
}
