"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Phone, Mail, MapPin, Landmark, AlertCircle } from "lucide-react";
import { envConfigured, getSupabase } from "@/lib/supabase";
import { APP_ORG } from "@/lib/constants";

interface PicItem { name: string; role: string; phone: string; email: string; unit: string }

export default function PicPage() {
  const [pic, setPic] = useState<PicItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!envConfigured) { setLoaded(true); return; }
    const sb = getSupabase()!;
    sb.from("system_settings").select("value").eq("key", "pic_info").maybeSingle().then(({ data }) => {
      const raw = (data?.value ?? null) as { items?: PicItem[] } | null;
      const items = raw?.items;
      if (items?.length) setPic(items);
      setLoaded(true);
    });
  }, []);

  return (
    <div className="hero-gradient hero-pattern min-h-screen px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <Link href="/" className="mb-6 flex items-center justify-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="KREDENS" className="h-12 w-12" />
          <div>
            <p className="text-lg font-extrabold text-white">KREDENS <span className="text-[#C9A227]">Kukar</span></p>
            <p className="text-[11px] text-slate-300">PIC / Kontak Pengelola Resmi</p>
          </div>
        </Link>

        <div className="rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
          <h1 className="flex items-center gap-2 text-xl font-extrabold text-[#0F2E4C]">
            <Landmark className="h-5 w-5 text-teal-700" /> PIC Pengelola KREDENS
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Informasi kontak resmi Person in Charge (PIC) pengelola kredensial. Data ini dikelola dan diperbarui
            langsung oleh Superadmin Dinas Kesehatan Kabupaten Kutai Kartanegara.
          </p>

          {!envConfigured && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              Data kontak resmi tersimpan pada backend Supabase. Konfigurasikan environment variables untuk mengambil data terkini.
            </div>
          )}

          {loaded && pic.length === 0 && (
            <p className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-400">
              Belum ada informasi PIC yang diatur oleh Superadmin.
            </p>
          )}

          <div className="mt-6 space-y-4">
            {pic.map((p, i) => (
              <div key={i} className="rounded-xl border border-slate-200 p-5">
                <p className="font-bold text-[#0F2E4C]">{p.name}</p>
                <p className="text-xs font-semibold text-teal-700">{p.role} • {p.unit}</p>
                <div className="mt-3 flex flex-col gap-2 text-xs text-slate-600 sm:flex-row sm:gap-6">
                  <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-teal-600" /> {p.phone}</span>
                  <span className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-teal-600" /> {p.email}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-xl border border-teal-700/20 bg-teal-50/60 p-4 text-xs leading-relaxed text-slate-600">
            <b className="text-teal-800">Jam layanan pengelolaan:</b> hari kerja (Senin–Jumat), pukul 08.00–16.00 WITA.
            Untuk pengaturan ulang password yang aman, hubungi PIC di atas — pengelola tidak dapat melihat password Anda,
            hanya dapat menerbitkan password sementara sekali pakai yang wajib Anda ganti setelah login.
          </div>

          <p className="mt-6 text-center text-xs text-slate-500">
            {APP_ORG}<br />Jl. Cut Nyak Dien No.33, Kel. Melayu, Kec. Tenggarong, Kutai Kartanegara, Kaltim
          </p>

          <div className="mt-4 flex justify-center">
            <Link href="/" className="inline-block rounded-lg border border-slate-300 px-5 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Kembali ke Beranda</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
