"use client";
import { useCallback, useEffect, useState } from "react";
import { Save } from "lucide-react";
import { PageHeader, Card, Field, Input, Select, Button, useToast, Spinner } from "@/components/ui";
import { getSupabase, dbErrorMessage } from "@/lib/supabase";
import { APP_ORG } from "@/lib/constants";

interface SettingRow { key: string; value: Record<string, unknown>; description: string | null }

const SETTING_META: Record<string, { label: string; type: "number" | "select" | "text"; options?: { value: string; label: string }[]; hint?: string }> = {
  operator_team_size: { // historis (konsep lama 3 operator) — tim asesor tetap 3
    label: "Jumlah Operator per Pengajuan", type: "number",
    hint: "Bawaan 3 operator per Asesi (kebijakan dapat diubah Superadmin)",
  },
  penetapan_authority: {
    label: "Pejabat Penetap Kewenangan Klinis", type: "select",
    options: [
      { value: "kepala_puskesmas", label: "Kepala Puskesmas (Permenkes 13/2025 Ps.178 ayat 5)" },
      { value: "dinkes", label: "Operator / Dinkes (kebijakan alternatif)" },
    ],
  },
  authority_validity_years: {
    label: "Masa Berlaku Kewenangan Klinis (tahun)", type: "number",
    hint: "Permenkes 13/2025 Ps.180 ayat (1): 5 tahun",
  },
  rekredensial_reminder_months: {
    label: "Pengingat Rekredensial (bulan sebelum berakhir)", type: "number",
  },
  letter_issued_days: {
    label: "Batas Penerbitan Surat Penugasan (hari kerja)", type: "number",
    hint: "Permenkes 13/2025 Ps.180 ayat (8): 5 hari kerja",
  },
};

export default function SuperadminPengaturanPage() {
  const { push } = useToast();
  const [rows, setRows] = useState<SettingRow[] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const sb = getSupabase()!;
    const { data } = await sb.from("system_settings").select("*").order("key");
    setRows((data as SettingRow[]) ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  function val(row: SettingRow): string {
    return String((row.value as { value?: string })?.value ?? "");
  }

  function upd(row: SettingRow, v: string) {
    setRows((prev) => prev!.map((r) => (r.key === row.key ? { ...r, value: { ...r.value, value: v } } : r)));
  }

  async function saveAll() {
    if (!rows) return;
    setBusy(true);
    try {
      const sb = getSupabase()!;
      for (const r of rows) {
        if (r.key in SETTING_META) {
          const { error } = await sb.from("system_settings").update({
            value: r.value, updated_at: new Date().toISOString(),
          }).eq("key", r.key);
          if (error) { push(dbErrorMessage(error), "error"); return; }
        }
      }
      push("Konfigurasi sistem tersimpan (tercatat pada audit log).");
    } finally {
      setBusy(false);
    }
  }

  if (rows === null) return <Spinner label="Memuat pengaturan..." />;

  const editable = rows.filter((r) => r.key in SETTING_META);

  return (
    <div className="space-y-5">
      <PageHeader title="Pengaturan Sistem"
        subtitle="Konfigurasi alur kebijakan — perubahan tercatat pada audit log"
        actions={<Button onClick={saveAll} loading={busy}><Save className="h-4 w-4" /> Simpan Semua</Button>} />

      <Card className="p-5">
        <h3 className="mb-4 font-bold text-[#0F2E4C]">Konfigurasi Kebijakan</h3>
        <div className="grid gap-5 sm:grid-cols-2">
          {editable.map((r) => {
            const meta = SETTING_META[r.key];
            return (
              <div key={r.key}>
                <Field label={meta.label} hint={meta.hint ?? r.description ?? ""}>
                  {meta.type === "select" ? (
                    <Select value={val(r)} onChange={(e) => upd(r, e.target.value)}>
                      {meta.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </Select>
                  ) : (
                    <Input type="number" value={val(r)} onChange={(e) => upd(r, e.target.value)} />
                  )}
                </Field>
              </div>
            );
          })}
        </div>
      </Card>

      <Card className="p-5">
        <h3 className="mb-2 font-bold text-[#0F2E4C]">Identitas Aplikasi (hanya baca)</h3>
        <dl className="space-y-2 text-xs">
          <div className="flex justify-between"><dt className="text-slate-500">Nama Aplikasi</dt><dd className="font-bold">KREDENS Kukar</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Kepanjangan</dt><dd className="text-right">Kredensial Tenaga Medis dan Tenaga Kesehatan Kabupaten Kutai Kartanegara</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Organisasi</dt><dd>{APP_ORG}</dd></div>
        </dl>
        <p className="mt-3 text-[11px] text-slate-400">
          Identitas aplikasi bawaan dari konfigurasi build (manifest PWA). Informasi kontak pengelola
          yang tampil publik diatur pada menu <b>Informasi PIC</b> (kunci <code>pic_info</code>).
        </p>
      </Card>

      <Card className="p-5">
        <h3 className="mb-2 font-bold text-[#0F2E4C]">Arsitektur (tetap sesuai ketentuan)</h3>
        <ul className="space-y-1.5 text-xs text-slate-600">
          <li>• Frontend: repository GitHub + hosting Cloudflare Pages (static export)</li>
          <li>• Backend: Supabase — PostgreSQL, Auth, Storage, Edge Functions</li>
          <li>• Data aplikasi tidak pernah disimpan pada localStorage — hanya session Auth Supabase</li>
          <li>• Keamanan data dijaga Row Level Security + Role-Based Access Control di backend</li>
        </ul>
      </Card>
    </div>
  );
}
