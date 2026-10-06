'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { Save, ShieldCheck } from 'lucide-react'
import { KEPUTUSAN_TIM_LABELS } from '@/lib/constants'

export type RekomendasiTimAwal = {
  kesimpulan: string
  tanggal: string | null
  simpulan: string | null
  catatan: string | null
  ketuaNama: string | null
  anggotaNama: string | null
} | null

export function RekomendasiTimForm({
  pengajuanId,
  awal,
  namaKetua,
}: {
  pengajuanId: string
  awal: RekomendasiTimAwal
  namaKetua: string
}) {
  const router = useRouter()
  const [form, setForm] = useState({
    kesimpulan: awal?.kesimpulan ?? '',
    tanggal: awal?.tanggal ?? '',
    simpulan: awal?.simpulan ?? '',
    catatan: awal?.catatan ?? '',
    ketuaNama: awal?.ketuaNama ?? namaKetua,
    anggotaNama: awal?.anggotaNama ?? '',
  })
  const [saving, setSaving] = useState(false)

  function set(field: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  async function simpan() {
    if (!form.kesimpulan) {
      toast.error('Pilih kesimpulan rekomendasi terlebih dahulu')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/staf/rekomendasi-tim', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pengajuanId, ...form }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error ?? 'Gagal menyimpan rekomendasi tim')
        return
      }
      toast.success('Rekomendasi tim berhasil ditetapkan')
      router.refresh()
    } catch {
      toast.error('Terjadi kesalahan jaringan')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" /> Kesimpulan & Penetapan Rekomendasi Tim
        </CardTitle>
        <CardDescription>
          Disusun Ketua Tim Kredensial berdasarkan hasil penilaian anggota tim. Penetapan
          meneruskan pengajuan ke tahap Rekomendasi Tim (Kepala Dinas).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="kesimpulan">Kesimpulan Rekomendasi *</Label>
            <select
              id="kesimpulan"
              value={form.kesimpulan}
              onChange={(e) => set('kesimpulan', e.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">— Pilih kesimpulan —</option>
              {Object.entries(KEPUTUSAN_TIM_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tanggal">Tanggal Penilaian</Label>
            <Input id="tanggal" type="date" value={form.tanggal} onChange={(e) => set('tanggal', e.target.value)} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="simpulan">Simpulan Penilaian</Label>
          <Textarea
            id="simpulan"
            rows={3}
            value={form.simpulan}
            onChange={(e) => set('simpulan', e.target.value)}
            placeholder="Ringkasan hasil penilaian tim terhadap kompetensi tenaga kesehatan…"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="catatan">Catatan Tim</Label>
          <Textarea
            id="catatan"
            rows={2}
            value={form.catatan}
            onChange={(e) => set('catatan', e.target.value)}
            placeholder="mis. perlu pembinaan berupa asistensi/pendampingan…"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ketua">Ketua Tim Kredensial</Label>
            <Input id="ketua" value={form.ketuaNama} onChange={(e) => set('ketuaNama', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="anggota">Anggota Tim (Perwakilan Penilai)</Label>
            <Input
              id="anggota"
              value={form.anggotaNama}
              onChange={(e) => set('anggotaNama', e.target.value)}
              placeholder="mis. drg. Siti Aminah, M.Kes"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={simpan} disabled={saving}>
            <Save className="mr-2 h-4 w-4" />
            {saving ? 'Menyimpan…' : 'Simpan & Tetapkan Rekomendasi'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
