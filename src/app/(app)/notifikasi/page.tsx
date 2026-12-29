"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { PageHeader, Button, EmptyState, Spinner } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import type { Notification } from "@/lib/types";
import { cn, fmtDateTime } from "@/lib/utils";

export default function NotifikasiPage() {
  const [items, setItems] = useState<Notification[] | null>(null);
  const router = useRouter();

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    const { data } = await sb.from("notifications").select("id, title, body, link, type, is_read, read_at, created_at").eq("user_id", user.id)
      .order("created_at", { ascending: false }).limit(100);
    setItems((data as Notification[]) ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function markAll() {
    const sb = getSupabase();
    if (!sb) return;
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    await sb.from("notifications").update({ is_read: true, read_at: new Date().toISOString() })
      .eq("user_id", user.id).eq("is_read", false);
    load();
  }

  async function open(n: Notification) {
    const sb = getSupabase();
    if (sb && !n.is_read) {
      await sb.from("notifications").update({ is_read: true, read_at: new Date().toISOString() }).eq("id", n.id);
    }
    if (n.link) router.push(n.link); // navigasi SPA tanpa reload penuh
    else load();
  }

  return (
    <div>
      <PageHeader
        title="Notifikasi"
        subtitle="Seluruh pemberitahuan sesuai role dan hak akses Anda"
        actions={
          <Button variant="outline" onClick={markAll}><CheckCheck className="h-4 w-4" /> Tandai semua dibaca</Button>
        }
      />
      {items === null ? (
        <Spinner label="Memuat notifikasi..." />
      ) : items.length === 0 ? (
        <EmptyState title="Belum ada notifikasi" message="Notifikasi akan muncul ketika ada aktivitas pengajuan, penugasan, penilaian, jadwal, atau surat terkait Anda." />
      ) : (
        <div className="space-y-2">
          {items.map((n) => (
            <button key={n.id} onClick={() => open(n)}
              className={cn(
                "block w-full rounded-xl border p-4 text-left transition hover:border-teal-500",
                n.is_read ? "border-slate-200 bg-white" : "border-teal-200 bg-teal-50/50"
              )}>
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-bold text-[#0F2E4C]">
                  <Bell className="h-3.5 w-3.5 text-teal-600" /> {n.title}
                  {!n.is_read && <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[9px] font-bold text-white">BARU</span>}
                </p>
                <span className="shrink-0 text-[10px] text-slate-400">{fmtDateTime(n.created_at)}</span>
              </div>
              {n.body && <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{n.body}</p>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
