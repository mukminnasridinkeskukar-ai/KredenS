"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Send, Save, FilePlus2 } from "lucide-react";
import { PageHeader, Card, Field, Input, Select, Textarea, Button, useToast, Spinner } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase, dbErrorMessage } from "@/lib/supabase";
import { APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { fetchProfessions } from "@/lib/queries";
import type { CredentialingPeriod, Profession } from "@/lib/types";

export default function AsesiPengajuanBaruPage() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const { push } = useToast();
  const [professions, setProfessions] = useState<Profession[]>([]);
  const [periods, setPeriods] = useState<CredentialingPeriod[]>([]);
  const [saving, setSaving] = useState<"draft" | "kirim" | null>(null);
  const [form, setForm] = useState({
    type: "kredensial_awal", profession_id: "", period_id: "", motivation: "",
  });

  useEffect(() => {
    if (!profile) return;
    const sb = getSupabase()!;
    fetchProfessions(sb).then(setProfessions);
    sb.from("credentialing_periods").select("*").in("status", ["aktif"]).order("start_date")
      .then(({ data }) => { if (data) setPeriods(data as CredentialingPeriod[]); });
    if (profile.profession_id) setForm((f) => ({ ...f, profession_id: profile.profession_id! }));
  }, [profile]);

  function upd(k: string, v: string) { setForm((f) => ({ ...f, [k]: v })); }

  function validate(): string {
    if (!form.type) return "Pilih jenis pengajuan.";
    if (!form.profession_id) return "Pilih profesi yang diajukan.";
    // Fasilitas wajib: tanpa fasilitas, penetapan kewenangan klinis oleh
    // kepala Puskesmas tidak dapat dilakukan (pengajuan akan buntu).
    if (!profile?.facility_id) return "Lengkapi Fasilitas Kesehatan pada menu Profil terlebih dahulu sebelum membuat pengajuan.";
    return "";
  }

  async function submit(kirim: boolean) {
    const v = validate();
    if (v) { push(v, "error"); return; }
    setSaving(kirim ? "kirim" : "draft");
    try {
      const sb = getSupabase()!;
      const { data, error } = await sb.from("credentialing_applications").insert({
        applicant_id: user!.id,
        type: form.type,
        profession_id: form.profession_id,
        period_id: form.period_id || null,
        facility_id: profile?.facility_id || null,
        motivation: form.motivation || null,
        status: "draft",
        current_stage: kirim ? "Menunggu pemeriksaan Operator" : "Draft",
      }).select("id, application_number").single();
      if (error) { push(dbErrorMessage(error), "error"); return; }

      if (kirim) {
        const { error: sendErr } = await sb.from("credentialing_applications")
          .update({ status: "diajukan" })
          .eq("id", data.id);
        if (sendErr) {
          push(`Pengajuan tersimpan sebagai draft, namun pengiriman gagal: ${dbErrorMessage(sendErr)}`, "error");
          router.push(`/asesi/pengajuan/detail?id=${data.id}`);
          return;
        }
        push(`Pengajuan ${data.application_number} berhasil dikirim.`);
      } else {
        push(`Draft ${data.application_number} tersimpan.`);
      }
      router.push(`/asesi/pengajuan/detail?id=${data.id}`);
    } finally {
      setSaving(null);
    }
  }

  if (!user || !profile) return <Spinner label="Memuat formulir..." />;

  return (
    <div>
      <PageHeader title="Pengajuan Kredensial Baru"
        subtitle="Lengkapi formulir, unggah dokumen pada langkah berikutnya, lalu kirim untuk diproses Operator" />

      <Card className="p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Jenis Pengajuan" required hint="Rekredensial dilakukan setelah 5 tahun atau dipercepat sesuai kondisi (Permenkes 13/2025 Ps.180)">
            <Select value={form.type} onChange={(e) => upd("type", e.target.value)}>
              {Object.entries(APPLICATION_TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </Field>
          <Field label="Profesi yang Diajukan" required>
            <Select value={form.profession_id} onChange={(e) => upd("profession_id", e.target.value)}>
              <option value="">- Pilih Profesi -</option>
              {professions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label="Periode Kredensial" hint="Bila tersedia — diatur Operator/Superadmin">
            <Select value={form.period_id} onChange={(e) => upd("period_id", e.target.value)}>
              <option value="">- Otomatis / Tanpa Periode -</option>
              {periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Motivasi / Pengantar (opsional)">
              <Textarea value={form.motivation} onChange={(e) => upd("motivation", e.target.value)}
                placeholder="Uraikan singkat latar belakang pengajuan, pengalaman kerja relevan, dan rencana pelayanan di Puskesmas" />
            </Field>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-teal-700/20 bg-teal-50/60 p-4 text-xs leading-relaxed text-slate-600">
          <b className="text-teal-800">Langkah setelah form ini:</b> pada halaman detail pengajuan, unggah dokumen persyaratan
          (STR, SIP, ijazah/profesi, surat rekomendasi faskes, SK penugasan, surat sehat, dan bukti SKP bila rekredensial).
          Sistem memvalidasi kelengkapan awal; Operator memeriksa administrasi selanjutnya. Penilaian mengikuti aspek
          Permenkes 13/2025 Pasal 180 ayat (5)-(6).
        </div>

        {!profile?.facility_id && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <b>Fasilitas Kesehatan belum terisi pada profil Anda.</b> Isi terlebih dahulu di menu Profil —
            pengajuan tanpa fasilitas tidak dapat diproses hingga penetapan kewenangan klinis.
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => submit(false)} loading={saving === "draft"} disabled={saving !== null}>
            <Save className="h-4 w-4" /> Simpan sebagai Draft
          </Button>
          <Button onClick={() => submit(true)} loading={saving === "kirim"} disabled={saving !== null}>
            <Send className="h-4 w-4" /> Simpan & Kirim Pengajuan
          </Button>
          <span className="text-[11px] text-slate-400 self-end flex items-center gap-1">
            <FilePlus2 className="h-3 w-3" /> Data tersimpan ke server Supabase — tidak menggunakan localStorage.
          </span>
        </div>
      </Card>
    </div>
  );
}
