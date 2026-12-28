"use client";
import { useEffect, useState } from "react";
import { CalendarDays, MapPin } from "lucide-react";
import { PageHeader, Card, Badge, EmptyState, Spinner } from "@/components/ui";
import { getSupabase, envConfigured } from "@/lib/supabase";
import { SCHEDULE_TYPE_LABEL, SCHEDULE_STATUS_LABEL, SCHEDULE_STATUS_TONE } from "@/lib/constants";
import type { Schedule } from "@/lib/types";
import { fmtDateTime } from "@/lib/utils";

export default function KepalaPuskesmasJadwalPage() {
  const [items, setItems] = useState<Schedule[] | null>(null);

  useEffect(() => {
    if (!envConfigured) { setItems([]); return; }
    const sb = getSupabase()!;
    // Hanya jadwal untuk publik/kepala_puskesmas — konsisten dengan halaman jadwal role lain
    sb.from("schedules").select("*").in("audience", ["publik", "kepala_puskesmas"]).neq("status", "dibatalkan")
      .order("start_time", { ascending: true }).limit(100)
      .then(({ data }) => setItems((data as Schedule[]) ?? []));
  }, []);

  if (items === null) return <Spinner label="Memuat jadwal..." />;

  return (
    <div>
      <PageHeader title="Jadwal Kredensial" subtitle="Jadwal kredensialing yang relevan bagi unit Anda" />
      {items.length === 0 ? <EmptyState title="Belum ada jadwal" /> : (
        <div className="space-y-3">
          {items.map((s) => (
            <Card key={s.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="font-bold text-[#0F2E4C]">{s.title}</p>
                <div className="flex items-center gap-1.5">
                  <Badge tone="bg-sky-50 text-sky-700 border-sky-200">{SCHEDULE_TYPE_LABEL[s.type] ?? s.type}</Badge>
                  <Badge tone={SCHEDULE_STATUS_TONE[s.status]}>{SCHEDULE_STATUS_LABEL[s.status] ?? s.status}</Badge>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 text-teal-600" /> {fmtDateTime(s.start_time)}</span>
                {s.location && <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-teal-600" /> {s.location}</span>}
              </div>
              {s.description && <p className="mt-1.5 text-xs text-slate-500">{s.description}</p>}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
