'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Loader2, Pencil, Plus, Info, Trash2, ListChecks, Search } from 'lucide-react'
import {
  KODE_DIMINTA,
  KODE_REKOMENDASI,
  DAFTAR_KEWENANGAN_REF,
} from '@/lib/constants'

type PengajuanRing = { id: string; kode: string; jenis: string; status: string }
type Kewenangan = {
  id: string; urutan: number; kodeRef: string | null; namaKewenangan: string
  kodeDiminta: string; kodeRekomendasi: string | null
}
type ItemTemplate = { id: string; kode: string; uraian: string; tingkatan: string | null }
type TemplateState = {
  profesi: string | null
  tersedia: boolean
  items: ItemTemplate[]
  pesan?: string
}

export default function KewenanganKlinisPage() {
  const [pengajuanList, setPengajuanList] = useState<PengajuanRing[]>([])
  const [selected, setSelected] = useState('')
  const [items, setItems] = useState<Kewenangan[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [edit, setEdit] = useState<Kewenangan | null>(null)
  const [form, setForm] = useState({ kodeRef: '', namaKewenangan: '', kodeDiminta: '1' })
  const [busy, setBusy] = useState(false)
  const [template, setTemplate] = useState<TemplateState>({ profesi: null, tersedia: false, items: [] })
  const [cariTemplate, setCariTemplate] = useState('')
  const [cariRef, setCariRef] = useState('')

  useEffect(() => {
    (async () => {
      const res = await fetch('/api/template-kewenangan')
      if (res.ok) setTemplate(await res.json())
    })()
  }, [])

  useEffect(() => {
    (async () => {
      const res = await fetch('/api/pengajuan')
      if (res.ok) {
        const list: PengajuanRing[] = await res.json()
        setPengajuanList(list)
        if (list.length > 0) setSelected((s) => s || list[0].id)
      }
      setLoading(false)
    })()
  }, [])

  const loadItems = useCallback(async (pid: string) => {
    const res = await fetch(`/api/pengajuan/${pid}/kewenangan`)
    if (res.ok) setItems(await res.json())
  }, [])

  useEffect(() => {
    if (!selected) return
    let cancelled = false
    fetch(`/api/pengajuan/${selected}/kewenangan`).then(async (res) => {
      if (res.ok && !cancelled) setItems(await res.json())
    })
    return () => {
      cancelled = true
    }
  }, [selected])

  const selectedP = pengajuanList.find((p) => p.id === selected)
  const editable = selectedP?.status === 'DRAFT'

  const hasilTemplate = cariTemplate.trim()
    ? template.items.filter(
        (it) =>
          it.kode.toLowerCase().includes(cariTemplate.toLowerCase()) ||
          it.uraian.toLowerCase().includes(cariTemplate.toLowerCase())
      )
    : template.items
  const tampilTemplate = hasilTemplate.slice(0, 150)

  const hasilRef = cariRef.trim()
    ? template.items.filter(
        (it) =>
          it.kode.toLowerCase().includes(cariRef.toLowerCase()) ||
          it.uraian.toLowerCase().includes(cariRef.toLowerCase())
      ).slice(0, 30)
    : template.items.slice(0, 30)

  function openAdd() {
    setEdit(null)
    setForm({ kodeRef: '', namaKewenangan: '', kodeDiminta: '1' })
    setCariRef('')
    setDialogOpen(true)
  }
  function openEdit(row: Kewenangan) {
    setEdit(row)
    setForm({ kodeRef: row.kodeRef ?? '', namaKewenangan: row.namaKewenangan, kodeDiminta: row.kodeDiminta })
    setCariRef('')
    setDialogOpen(true)
  }

  async function save() {
    if (!form.namaKewenangan.trim()) {
      toast.error('Nama diagnosa/keterampilan wajib diisi')
      return
    }
    setBusy(true)
    const res = await fetch(
      edit ? `/api/pengajuan/${selected}/kewenangan/${edit.id}` : `/api/pengajuan/${selected}/kewenangan`,
      {
        method: edit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, kodeRef: form.kodeRef || null }),
      }
    )
    setBusy(false)
    if (res.ok) {
      toast.success('Kewenangan klinis disimpan.')
      setDialogOpen(false)
      loadItems(selected)
    } else {
      const d = await res.json()
      toast.error(d.error ?? 'Gagal menyimpan')
    }
  }

  async function hapus(id: string) {
    const res = await fetch(`/api/pengajuan/${selected}/kewenangan/${id}`, { method: 'DELETE' })
    if (res.ok) { toast.success('Item dihapus.'); loadItems(selected) }
    else {
      const d = await res.json()
      toast.error(d.error ?? 'Gagal menghapus')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Rincian Kewenangan Klinis</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Daftar diagnosa/keterampilan yang Anda usulkan, mengacu pada daftar Kewenangan Klinis
          yang ditetapkan Kepala Dinas Kesehatan Kabupaten Kutai Kartanegara.
        </p>
      </div>

      {template.tersedia ? (
        <Card>
          <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle className="text-base">Daftar Acuan Kewenangan Klinis — {template.profesi}</CardTitle>
              <CardDescription>
                {template.items.length} item sesuai profesi Anda. Pilih dari daftar ini saat
                mengusulkan kewenangan pada pengajuan.
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={cariTemplate}
                onChange={(e) => setCariTemplate(e.target.value)}
                placeholder="Cari kode / tindakan..."
                className="pl-9"
              />
            </div>
          </CardHeader>
          <CardContent>
            <div className="max-h-96 overflow-auto rounded-lg border">
              <Table>
                <TableHeader className="sticky top-0 bg-background">
                  <TableRow>
                    <TableHead className="w-10">No</TableHead>
                    <TableHead className="w-32">Kode</TableHead>
                    <TableHead>Daftar Tindakan Klinis</TableHead>
                    <TableHead className="w-28">Tingkatan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tampilTemplate.map((it, i) => (
                    <TableRow key={it.id}>
                      <TableCell>{i + 1}</TableCell>
                      <TableCell className="font-mono text-xs">{it.kode}</TableCell>
                      <TableCell className="text-xs leading-snug">{it.uraian}</TableCell>
                      <TableCell className="text-xs">{it.tingkatan || '—'}</TableCell>
                    </TableRow>
                  ))}
                  {tampilTemplate.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                        Tidak ada yang cocok dengan pencarian.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            {hasilTemplate.length > tampilTemplate.length && (
              <p className="mt-2 text-xs text-muted-foreground">
                Menampilkan 150 dari {hasilTemplate.length} item — gunakan pencarian untuk
                mempersempit.
              </p>
            )}
          </CardContent>
        </Card>
      ) : (
        template.pesan && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {template.pesan} Daftar kewenangan per profesi dikelola oleh Superadmin Dinas
              Kesehatan melalui unggah massal.
            </span>
          </div>
        )
      )}

      {pengajuanList.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <ListChecks className="h-12 w-12 text-muted-foreground/40" />
            <p className="font-semibold">Belum ada pengajuan</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Rincian kewenangan klinis terhubung dengan pengajuan. Buat pengajuan terlebih
              dahulu pada menu Pengajuan.
            </p>
            <Button asChild className="mt-2">
              <Link href="/pengajuan">Ke Menu Pengajuan</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="max-w-sm space-y-1.5">
            <Label>Pilih Pengajuan</Label>
            <Select value={selected} onValueChange={setSelected}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Pilih pengajuan..." />
              </SelectTrigger>
              <SelectContent>
                {pengajuanList.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.kode} · {p.jenis === 'KREDENSIAL' ? 'Kredensial' : 'Rekredensial'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Legenda kode */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Kode untuk Tenaga Kesehatan Pengusul</CardTitle>
                <CardDescription>Gunakan sesuai kondisi kompetensi Anda</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {Object.entries(KODE_DIMINTA).map(([kode, arti]) => (
                  <div key={kode} className="flex items-start gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-bold text-primary">
                      {kode}
                    </span>
                    <span>{arti}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Kode untuk Tim Kredensial/Mitra Bestari</CardTitle>
                <CardDescription>Diisi oleh tim pada tahap penilaian</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {Object.entries(KODE_REKOMENDASI).map(([kode, arti]) => (
                  <div key={kode} className="flex items-start gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-bold text-muted-foreground">
                      {kode}
                    </span>
                    <span>{arti}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {selectedP && !editable && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              Pengajuan {selectedP.kode} sudah dikirim, daftar ini tidak dapat diubah lagi.
            </div>
          )}

          <Card>
            <CardHeader className="flex-row items-start justify-between space-y-0">
              <div>
                <CardTitle>Daftar Kewenangan Klinis Diusulkan</CardTitle>
                <CardDescription>
                  {items.length} item · {selectedP?.kode}
                </CardDescription>
              </div>
              {editable && (
                <Button size="sm" onClick={openAdd}>
                  <Plus className="mr-1.5 h-4 w-4" /> Tambah Kewenangan
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {items.length === 0 ? (
                <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Belum ada kewenangan klinis yang diusulkan.
                  {editable && ' Tambahkan minimal satu item sebelum mengajukan.'}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">No</TableHead>
                        <TableHead className="w-24">Kode</TableHead>
                        <TableHead>Daftar Diagnosa/Keterampilan</TableHead>
                        <TableHead className="w-20">Diminta</TableHead>
                        <TableHead className="w-28">Rekomendasi</TableHead>
                        {editable && <TableHead className="w-24 text-right">Aksi</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((row, i) => (
                        <TableRow key={row.id}>
                          <TableCell>{i + 1}</TableCell>
                          <TableCell className="font-mono text-xs">{row.kodeRef ?? '-'}</TableCell>
                          <TableCell className="font-medium">{row.namaKewenangan}</TableCell>
                          <TableCell>
                            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-xs font-bold text-primary">
                              {row.kodeDiminta}
                            </span>
                          </TableCell>
                          <TableCell>
                            {row.kodeRekomendasi ? (
                              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-100 text-xs font-bold text-emerald-700">
                                {row.kodeRekomendasi}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          {editable && (
                            <TableCell className="text-right">
                              <Button size="icon" variant="ghost" onClick={() => openEdit(row)} aria-label="Sunting">
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button size="icon" variant="ghost" className="text-red-600" aria-label="Hapus">
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Hapus kewenangan?</AlertDialogTitle>
                                    <AlertDialogDescription>{row.namaKewenangan}</AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Batal</AlertDialogCancel>
                                    <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={() => hapus(row.id)}>
                                      Hapus
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Dialog tambah/edit */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{edit ? 'Sunting' : 'Tambah'} Kewenangan Klinis</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="space-y-1.5">
              <Label className="text-[13px]">
                Kode {template.tersedia ? `— dari daftar ${template.profesi}` : '(opsional — dari daftar Dinkes Kukar)'}
              </Label>
              {template.tersedia ? (
                <div className="space-y-2">
                  <Input
                    value={cariRef}
                    onChange={(e) => setCariRef(e.target.value)}
                    placeholder="Cari kode atau nama tindakan..."
                  />
                  <div className="max-h-52 overflow-auto rounded-lg border">
                    {hasilRef.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() =>
                          setForm({ ...form, kodeRef: it.kode, namaKewenangan: it.uraian })
                        }
                        className={`flex w-full items-start gap-3 border-b px-3 py-2 text-left text-xs last:border-0 hover:bg-muted ${
                          form.kodeRef === it.kode ? 'bg-primary/10' : ''
                        }`}
                      >
                        <span className="w-28 shrink-0 font-mono font-semibold">{it.kode}</span>
                        <span className="leading-snug">{it.uraian}</span>
                      </button>
                    ))}
                    {hasilRef.length === 0 && (
                      <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                        Tidak ada yang cocok — tulis nama tindakan secara manual di bawah.
                      </p>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Klik salah satu baris untuk mengisi kode &amp; nama secara otomatis, atau
                    tulis manual pada kolom di bawah.
                  </p>
                </div>
              ) : (
                <Select
                  value={form.kodeRef || 'TANPA_KODE'}
                  onValueChange={(v) => {
                    if (v === 'TANPA_KODE') {
                      setForm({ ...form, kodeRef: '', namaKewenangan: '' })
                    } else {
                      const ref = DAFTAR_KEWENANGAN_REF.find((r) => r.kode === v)
                      setForm({ ...form, kodeRef: v, namaKewenangan: ref?.nama ?? form.namaKewenangan })
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Pilih kode kewenangan..." />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    <SelectItem value="TANPA_KODE">Tanpa kode (tulis manual)</SelectItem>
                    {DAFTAR_KEWENANGAN_REF.map((r) => (
                      <SelectItem key={r.kode} value={r.kode}>
                        {r.kode} — {r.nama}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-[13px]">Daftar Diagnosa/Keterampilan</Label>
              <Input
                value={form.namaKewenangan}
                onChange={(e) => setForm({ ...form, namaKewenangan: e.target.value })}
                placeholder="Tulis nama diagnosa atau keterampilan"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[13px]">Kode Permintaan (sebagai Pengusul)</Label>
              <Select value={form.kodeDiminta} onValueChange={(v) => setForm({ ...form, kodeDiminta: v })}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(KODE_DIMINTA).map(([kode, arti]) => (
                    <SelectItem key={kode} value={kode}>
                      {kode} — {arti}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Batal</Button>
            <Button onClick={save} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
