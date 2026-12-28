"use client";
import { useEffect, useState } from "react";
import { CalendarDays, Clock, MapPin } from "lucide-react";
import { PageHeader, Card, EmptyState, Spinner, Badge } from "@/components/ui";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { SCHEDULE_TYPE_LABEL, SCHEDULE_STATUS_LABEL, SCHEDULE_STATUS_TONE } from "@/lib/constants";
import type { Schedule } from "@/lib/types";
import { fmtDateTime } from "@/lib/utils";

export default function AsesiJadwalPage() {
  const [items, setItems] = useState<Schedule[] | null>(null);

  useEffect(() => {
    if (!envConfigured) { setItems([]); return; }
    const sb = getSupabase()!;
    // Jadwal mendekat tampil lebih dulu (urut naik dari waktu sekarang)
    sb.from("schedules").select("*").in("audience", ["publik", "asesi"]).neq("status", "dibatalkan")
      .gte("start_time", new Date().toISOString())
      .order("start_time", { ascending: true }).limit(100)
      .then(async ({ data, error }) => {
        if (error || (data && data.length > 0)) { setItems(error ? [] : (data as Schedule[])); return; }
        // Semua jadwal mendatang kosong → tampilkan riwayat terbaru sebagai referensi
        const { data: past } = await sb.from("schedules").select("*")
          .in("audience", ["publik", "asesi"]).neq("status", "dibatalkan")
          .order("start_time", { ascending: false }).limit(20);
        setItems((past as Schedule[]) ?? []);
      });
  }, []);

  if (items === null) return <Spinner label="Memuat jadwal..." />;

  return (
    <div>
      <PageHeader title="Jadwal Kredensial" subtitle="Jadwal pengajuan, pemeriksaan administrasi, penilaian, kredensialing, dan tahapan lanjutan" />
      {items.length === 0 ? (
        <EmptyState title="Belum ada jadwal" message="Perubahan jadwal akan diumumkan melalui notifikasi dan halaman ini." />
      ) : (
        <div className="space-y-3">
          {items.map((s) => (
            <Card key={s.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-[#0F2E4C]">{s.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{SCHEDULE_TYPE_LABEL[s.type] ?? s.type}</p>
                </div>
                <Badge tone={SCHEDULE_STATUS_TONE[s.status]}>{SCHEDULE_STATUS_LABEL[s.status] ?? s.status}</Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 text-teal-600" /> {fmtDateTime(s.start_time)}</span>
                {s.end_time && <span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-teal-600" /> s.d. {fmtDateTime(s.end_time)}</span>}
                {s.location && <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-teal-600" /> {s.location}</span>}
              </div>
              {s.description && <p className="mt-2 text-xs leading-relaxed text-slate-600">{s.description}</p>}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
