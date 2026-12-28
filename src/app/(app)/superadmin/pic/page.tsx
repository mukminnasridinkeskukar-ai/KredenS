"use client";
import { useCallback, useEffect, useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { PageHeader, Card, Badge, Button, Field, Input, Textarea, useToast, Spinner, EmptyState } from "@/components/ui";
import { getSupabase, dbErrorMessage } from "@/lib/supabase";

interface PicItem { name: string; role: string; phone: string; email: string; unit: string }

export default function SuperadminPicPage() {
  const { push } = useToast();
  const [items, setItems] = useState<PicItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const sb = getSupabase()!;
    const { data } = await sb.from("system_settings").select("value").eq("key", "pic_info").maybeSingle();
    const raw = (data?.value ?? null) as { items?: PicItem[] } | null;
    const picItems = raw?.items ?? [];
    setItems(picItems.length ? picItems : [{ name: "", role: "", phone: "", email: "", unit: "" }]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  function upd(i: number, k: keyof PicItem, v: string) {
    setItems((prev) => prev.map((p, idx) => (idx === i ? { ...p, [k]: v } : p)));
  }

  async function save() {
    setBusy(true);
    try {
      const sb = getSupabase()!;
      const valid = items.filter((x) => x.name.trim());
      const { error } = await sb.from("system_settings").upsert({
        key: "pic_info",
        value: { items: valid },
        updated_at: new Date().toISOString(),
      }, { onConflict: "key" });
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push("Informasi PIC tersimpan — tampil pada halaman PIC dan landing page.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner label="Memuat informasi PIC..." />;

  return (
    <div className="space-y-5">
      <PageHeader title="Informasi PIC / Kontak Pengelola"
        subtitle="Kontak resmi pengelola KREDENS yang ditampilkan publik — dapat diubah sewaktu-waktu"
        actions={<Button onClick={save} loading={busy}><Save className="h-4 w-4" /> Simpan</Button>} />

      <div className="space-y-4">
        {items.map((p, i) => (
          <Card key={i} className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-bold text-[#0F2E4C]">PIC #{i + 1}</p>
              {items.length > 1 && (
                <Button size="sm" variant="ghost" onClick={() => setItems((prev) => prev.filter((_, idx) => idx !== i))}>
                  <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                </Button>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nama"><Input value={p.name} onChange={(e) => upd(i, "name", e.target.value)} placeholder="cth: Tim Pengelola KREDENS" /></Field>
              <Field label="Peran"><Input value={p.role} onChange={(e) => upd(i, "role", e.target.value)} placeholder="cth: PIC Kredensial" /></Field>
              <Field label="Telepon"><Input value={p.phone} onChange={(e) => upd(i, "phone", e.target.value)} /></Field>
              <Field label="Email"><Input type="email" value={p.email} onChange={(e) => upd(i, "email", e.target.value)} /></Field>
              <Field label="Unit / Bidang"><Input value={p.unit} onChange={(e) => upd(i, "unit", e.target.value)} className="sm:col-span-1" /></Field>
            </div>
          </Card>
        ))}
        <Button variant="outline" onClick={() => setItems((prev) => [...prev, { name: "", role: "", phone: "", email: "", unit: "" }])}>
          <Plus className="h-4 w-4" /> Tambah PIC
        </Button>
      </div>
    </div>
  );
}
