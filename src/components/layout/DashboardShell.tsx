"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard, Users, Building2, Stethoscope, FileText, UsersRound, ClipboardList,
  ShieldCheck, FileSignature, Calendar, Clock, Megaphone, Scale, Contact, BarChart3,
  History, Settings, Book, User, Bell, LogOut, Menu, X, AlertCircle, ChevronRight, UserX,
} from "lucide-react";
import { useAuth, describeAuthError } from "@/lib/auth";
import { SIDEBAR_MENUS, ROLE_LABEL, ROLE_HOME } from "@/lib/constants";
import type { UserRole, Notification } from "@/lib/types";
import { cn, fmtDateTime } from "@/lib/utils";
import { OfflineIndicator } from "@/components/OfflineIndicator";
import { Spinner, Button } from "@/components/ui";
import { getSupabase, envConfigured } from "@/lib/supabase";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  layout: LayoutDashboard, users: Users, building: Building2, stethoscope: Stethoscope,
  filetext: FileText, usersround: UsersRound, clipboard: ClipboardList, shield: ShieldCheck,
  filesign: FileSignature, calendar: Calendar, clock: Clock, megaphone: Megaphone,
  scale: Scale, contact: Contact, chart: BarChart3, history: History, settings: Settings,
  book: Book, user: User,
};

function Sidebar({ role, pathname, onNavigate }: { role: UserRole; pathname: string; onNavigate?: () => void }) {
  const items = SIDEBAR_MENUS[role] ?? [];
  return (
    <nav className="flex h-full flex-col no-print" aria-label="Menu navigasi">
      {/* Identitas aplikasi */}
      <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="Logo" className="h-9 w-9 rounded-lg" />
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold text-white">KREDENS <span className="text-[#C9A227]">Kukar</span></p>
          <p className="mt-0.5 inline-flex rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-teal-200">
            {ROLE_LABEL[role]}
          </p>
        </div>
      </div>

      {/* Menu utama (scroll internal bila melebihi tinggi layar) */}
      <div className="sidebar-scroll flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
        <p className="px-2 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-widest text-slate-400/80">Menu Utama</p>
        {items.map((m) => {
          const Icon = ICONS[m.icon] ?? LayoutDashboard;
          const active = m.exact ? pathname === m.href : pathname.startsWith(m.href);
          return (
            <Link
              key={m.href}
              href={m.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors duration-150",
                active
                  ? "bg-teal-600 text-white shadow-[0_2px_8px_rgba(13,148,136,0.35)]"
                  : "text-slate-300 hover:bg-white/5 hover:text-white"
              )}
            >
              {active && <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-[#C9A227]" aria-hidden="true" />}
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{m.label}</span>
              {active && <ChevronRight className="ml-auto h-3 w-3 shrink-0 opacity-70" />}
            </Link>
          );
        })}

        {/* Menu universal */}
        <p className="px-2 pb-1.5 pt-3 text-[10px] font-bold uppercase tracking-widest text-slate-400/80">Umum</p>
        <Link href="/notifikasi" onClick={onNavigate}
          aria-current={pathname === "/notifikasi" ? "page" : undefined}
          className={cn(
            "relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors duration-150",
            pathname === "/notifikasi"
              ? "bg-teal-600 text-white shadow-[0_2px_8px_rgba(13,148,136,0.35)]"
              : "text-slate-300 hover:bg-white/5 hover:text-white"
          )}>
          {pathname === "/notifikasi" && <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-[#C9A227]" aria-hidden="true" />}
          <Bell className="h-4 w-4 shrink-0" /> Notifikasi
        </Link>
        {role !== "asesi" && (
          <Link href="/profil" onClick={onNavigate}
            aria-current={pathname === "/profil" ? "page" : undefined}
            className={cn(
              "relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors duration-150",
              pathname === "/profil"
                ? "bg-teal-600 text-white shadow-[0_2px_8px_rgba(13,148,136,0.35)]"
                : "text-slate-300 hover:bg-white/5 hover:text-white"
            )}>
            {pathname === "/profil" && <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-[#C9A227]" aria-hidden="true" />}
            <User className="h-4 w-4 shrink-0" /> Profil Saya
          </Link>
        )}
      </div>

      {/* Penanda institusi */}
      <div className="border-t border-white/10 px-4 py-3">
        <p className="text-[10px] leading-relaxed text-slate-400">
          Dinas Kesehatan<br />Kabupaten Kutai Kartanegara
        </p>
      </div>
    </nav>
  );
}

function NotificationBell({ uid }: { uid: string }) {
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !uid) return;
    // uid berasal dari sesi AuthProvider — tidak perlu panggilan auth.getUser()
    // (round-trip jaringan) pada setiap polling 60 detik.
    const { data } = await sb
      .from("notifications")
      .select("id, title, body, link, is_read, created_at")
      .eq("user_id", uid)
      .order("created_at", { ascending: false }).limit(10);
    if (data) {
      setItems(data as Notification[]);
      setUnread((data as Notification[]).filter((n) => !n.is_read).length);
    }
  }, [uid]);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    const onVis = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [load]);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  async function markRead(n: Notification) {
    const sb = getSupabase();
    if (sb && !n.is_read) {
      await sb.from("notifications").update({ is_read: true, read_at: new Date().toISOString() }).eq("id", n.id);
      load();
    }
    if (n.link) router.push(n.link); // navigasi SPA — tanpa reload penuh
    else setOpen(false);
  }

  return (
    <div className="relative no-print" ref={boxRef}>
      <button onClick={() => setOpen((v) => !v)} className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700" aria-label="Notifikasi">
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
            <p className="text-sm font-bold text-[#0F2E4C]">Notifikasi</p>
            <Link href="/notifikasi" className="text-xs font-semibold text-teal-700 hover:underline">Lihat semua</Link>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {items.length === 0 ? (
              <p className="p-5 text-center text-xs text-slate-400">Belum ada notifikasi.</p>
            ) : items.map((n) => (
              <button key={n.id} onClick={() => markRead(n)}
                className={cn("block w-full border-b border-slate-50 px-4 py-3 text-left transition hover:bg-slate-50", !n.is_read && "bg-teal-50/50")}>
                <p className="flex items-center gap-2 text-xs font-bold text-[#0F2E4C]">
                  {n.title}
                  {!n.is_read && <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">{n.body}</p>
                <p className="mt-1 text-[10px] text-slate-400">{fmtDateTime(n.created_at)}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Shell dashboard — dirender SATU KALI oleh src/app/(app)/layout.tsx.
 * Pemeriksaan role per-section dilakukan RoleGuard di layout per-role
 * (bukan di sini) agar tidak menimbulkan shell ganda.
 */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { ready, envReady, user, role, roleError, refreshProfile, signOut } = useAuth();
  const [drawer, setDrawer] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  // Redirect ke login bila sesi hilang (logout / expired)
  useEffect(() => {
    if (ready && envReady && !user) router.replace("/login");
  }, [ready, envReady, user, router]);

  if (!ready) {
    return <div className="flex min-h-dvh items-center justify-center bg-[#F6F9FB]"><Spinner label="Memuat..." /></div>;
  }

  if (!envReady) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F6F9FB] px-4">
        <div className="max-w-lg rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-3 text-lg font-bold text-amber-800">Backend Belum Terhubung</h1>
          <p className="mt-2 text-sm text-amber-700">
            Konfigurasikan <code className="rounded bg-amber-100 px-1">NEXT_PUBLIC_SUPABASE_URL</code> dan
            <code className="mx-1 rounded bg-amber-100 px-1">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> pada
            environment variables, lalu jalankan SQL migration pada proyek Supabase Anda.
            Panduan lengkap tersedia pada <b>PANDUAN_DEPLOYMENT.md</b> di dokumentasi proyek.
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <div className="flex min-h-dvh items-center justify-center bg-[#F6F9FB]"><Spinner label="Memeriksa sesi..." /></div>;
  }

  // Akun tanpa role aktif: pesan penyebab nyata + satu kali coba ulang (tanpa loop).
  if (!role) {
    const detail = describeAuthError(roleError);
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F6F9FB] px-4">
        <div className="max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
          <UserX className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-3 text-lg font-bold text-amber-800">Akun Belum Memiliki Peran</h1>
          <p className="mt-2 text-sm text-amber-700">
            Login berhasil, namun belum ada peran aktif yang terhubung dengan akun Anda.
          </p>
          {detail && (
            <p className="mt-3 rounded-lg border border-amber-300 bg-white p-3 text-left text-xs leading-relaxed text-amber-900">
              <b>Penyebab terdeteksi:</b> {detail}
            </p>
          )}
          {!detail && (
            <p className="mt-2 text-xs text-amber-600">
              Hubungi PIC/Superadmin Dinkes Kutai Kartanegara agar peran akun ditetapkan.
            </p>
          )}
          <div className="mt-4 flex items-center justify-center gap-2">
            <Button
              variant="outline"
              disabled={retrying}
              onClick={async () => {
                setRetrying(true);
                try { await refreshProfile(); } finally { setRetrying(false); }
              }}
            >
              {retrying ? "Memeriksa..." : "Coba Periksa Ulang"}
            </Button>
            <Button variant="ghost" onClick={signOut}>Keluar dari Akun</Button>
          </div>
        </div>
      </div>
    );
  }

  // Judul + breadcrumb dari menu aktif (satu header bersama untuk semua halaman)
  const universalTitle =
    pathname === "/notifikasi" ? "Notifikasi" :
    pathname === "/profil" ? "Profil Saya" : null;
  const currentTitle = universalTitle ?? [...(SIDEBAR_MENUS[role] ?? [])].find(
    (m) => (m.exact ? pathname === m.href : pathname.startsWith(m.href))
  )?.label ?? "Dashboard";

  return (
    <div className="flex min-h-dvh bg-[#F6F9FB]">
      {/* Sidebar desktop — fixed, w-64 (256px), konten digeser lg:pl-64 */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-[#0B3B5C] lg:block no-print">
        <Sidebar role={role} pathname={pathname} />
      </aside>

      {/* Drawer mobile/tablet (<1024px) */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-[#0B3B5C] shadow-2xl">
            <button onClick={() => setDrawer(false)} className="absolute right-3 top-4 z-10 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Tutup menu">
              <X className="h-5 w-5" />
            </button>
            <Sidebar role={role} pathname={pathname} onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <OfflineIndicator />

        {/* ===== HEADER TUNGGAL ===== */}
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur no-print">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <button onClick={() => setDrawer(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Buka menu">
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-[11px] font-medium text-slate-400 sm:flex">
                  <Link href={ROLE_HOME[role]} className="hover:text-teal-700">{ROLE_LABEL[role]}</Link>
                  <ChevronRight className="h-3 w-3" aria-hidden="true" />
                  <span className="truncate text-slate-500">{currentTitle}</span>
                </nav>
                <h1 className="truncate text-sm font-bold text-[#0F2E4C] sm:text-base">{currentTitle}</h1>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <NotificationBell uid={user.id} />
              <Link href={role === "asesi" ? "/asesi/profil" : "/profil"}
                className="hidden items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 md:flex">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-700 text-[10px] font-bold text-white">
                  {(user.email?.split("@")[0] ?? "A").slice(0, 2).toUpperCase()}
                </span>
                {user.email?.split("@")[0]}
              </Link>
              <Button variant="ghost" size="sm" onClick={signOut} title="Keluar">
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Keluar</span>
              </Button>
            </div>
          </div>
        </header>

        {/* ===== KONTEN UTAMA — full width mengikuti area tersedia ===== */}
        <main className="w-full flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>

        <footer className="border-t border-slate-200 px-4 py-3 text-center text-[11px] text-slate-400 no-print sm:px-6 lg:px-8">
          KREDENS Kukar — Kredensial Tenaga Medis dan Tenaga Kesehatan Kabupaten Kutai Kartanegara
        </footer>
      </div>
    </div>
  );
}
