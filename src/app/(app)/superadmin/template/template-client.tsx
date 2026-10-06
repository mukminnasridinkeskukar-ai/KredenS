'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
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
} from '@/components/ui/alert-dialog'
import { BookOpenCheck, FileUp, Loader2, Search, Trash2 } from 'lucide-react'

type Item = { kode: string; uraian: string; tingkatan: string }
type ProfesiCount = { profesi: string; jumlah: number }

/** Ambil isi workbook menjadi baris mentah per sheet. */
function bacaWorkbook(file: File): Promise<Record<string, unknown[][]>> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const wb = XLSX.read(reader.result, { type: 'array' })
        const out: Record<string, unknown[][]> = {}
        for (const name of wb.SheetNames) {
          out[name] = XLSX.utils.sheet_to_json(wb.Sheets[name], {
            header: 1,
            defval: '',
            blankrows: false,
          })
        }
        resolve(out)
      } catch (e) {
        reject(e)
      }
    }
    reader.onerror = () => reject(new Error('Gagal membaca file'))
    reader.readAsArrayBuffer(file)
  })
}

/** Deteksi kolom Kode / Uraian / Tingkatan dari baris-baris satu sheet. */
function ekstrakRows(rows: unknown[][]): { items: Item[]; pesan: string } {
  if (rows.length === 0) return { items: [], pesan: 'Sheet kosong.' }

  const cariKolom = (pola: RegExp) => {
    for (const row of rows.slice(0, 6)) {
      for (let c = 0; c < Math.min(row.length, 10); c++) {
        if (pola.test(String(row[c] ?? '').trim())) return c
      }
    }
    return -1
  }

  let cKode = cariKolom(/^kode$/i)
  let cUraian = cariKolom(/tindakan|kewenangan|uraian|nama/i)
  let cTingkat = cariKolom(/tingkat/i)

  // fallback: kolom pertama = kode, kedua = uraian
  if (cKode === -1 && cUraian === -1) {
    cKode = 0
    cUraian = 1
  }
  if (cKode === -1) cKode = 0
  if (cUraian === -1) cUraian = cKode === 0 ? 1 : 0

  const bersih = (v: unknown) =>
    String(v ?? '')
      .replace(/[\r\n]+/g, ' ')
      .replace(/[●▪•]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()

  const items: Item[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    const kode = bersih(row[cKode])
    const uraian = bersih(row[cUraian])
    if (!kode || !uraian) continue
    if (/^kode$/i.test(kode) || /^no$/i.test(kode)) continue // baris header
    if (/^daftar tindakan klinis$/i.test(uraian)) continue
    const key = kode.toUpperCase()
    if (seen.has(key)) continue
    seen.add(key)
    items.push({ kode, uraian, tingkatan: cTingkat >= 0 ? bersih(row[cTingkat]) : '' })
  }
  return {
    items,
    pesan:
      cKode >= 0 && cUraian >= 0
        ? `Kolom terdeteksi: kode (kolom ${cKode + 1}), uraian (kolom ${cUraian + 1})${cTingkat >= 0 ? `, tingkatan (kolom ${cTingkat + 1})` : ''}`
        : 'Kolom tidak terdeteksi dari judul — memakai asumsi kolom 1 = kode, kolom 2 = uraian',
  }
}

export function TemplateKewenanganClient() {
  const [profesiList, setProfesiList] = useState<ProfesiCount[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [sheetList, setSheetList] = useState<string[]>([])
  const [sheet, setSheet] = useState('')
  const [rowsBySheet, setRowsBySheet] = useState<Record<string, unknown[][]>>({})
  const [items, setItems] = useState<Item[]>([])
  const [infoParse, setInfoParse] = useState('')
  const [profesi, setProfesi] = useState('')
  const [timpa, setTimpa] = useState(true)
  const [busy, setBusy] = useState(false)
  const [hapus, setHapus] = useState<ProfesiCount | null>(null)
  const [cari, setCari] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const muat = useCallback(async () => {
    setLoading(true)
    const res = await fetch('/api/superadmin/template-kewenangan')
    if (res.ok) {
      const d = await res.json()
      setProfesiList(d.profesi ?? [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    muat()
  }, [muat])

  async function onFile(f: File) {
    setBusy(true)
    try {
      const data = await bacaWorkbook(f)
      setRowsBySheet(data)
      setSheetList(Object.keys(data))
      setSheet(Object.keys(data)[0] ?? '')
      setDialogOpen(true)
      setItems([])
      setInfoParse('')
    } catch {
      toast.error('File tidak dapat dibaca. Gunakan .xlsx, .xls, atau .csv')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  useEffect(() => {
    if (!dialogOpen || !sheet || !rowsBySheet[sheet]) return
    const { items: it, pesan } = ekstrakRows(rowsBySheet[sheet])
    setItems(it)
    setInfoParse(pesan)
    if (it.length === 0) toast.error('Tidak ada baris valid pada sheet ini')
  }, [dialogOpen, sheet, rowsBySheet])

  async function simpan() {
    if (!profesi.trim()) {
      toast.error('Nama profesi wajib diisi')
      return
    }
    if (items.length === 0) {
      toast.error('Tidak ada baris untuk diunggah')
      return
    }
    setBusy(true)
    const res = await fetch('/api/superadmin/template-kewenangan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profesi: profesi.trim(), timpa, rows: items }),
    })
    setBusy(false)
    const d = await res.json().catch(() => ({}))
    if (res.ok) {
      toast.success(d.message ?? 'Tersimpan')
      setDialogOpen(false)
      setProfesi('')
      muat()
    } else {
      toast.error(d.error ?? 'Gagal menyimpan')
    }
  }

  async function hapusProfesi(p: ProfesiCount) {
    setBusy(true)
    const res = await fetch(`/api/superadmin/template-kewenangan?profesi=${encodeURIComponent(p.profesi)}`, {
      method: 'DELETE',
    })
    setBusy(false)
    const d = await res.json().catch(() => ({}))
    if (res.ok) {
      toast.success(d.message ?? 'Terhapus')
      setHapus(null)
      muat()
    } else {
      toast.error(d.error ?? 'Gagal menghapus')
    }
  }

  const filtered = cari.trim()
    ? items.filter(
        (it) =>
          it.kode.toLowerCase().includes(cari.toLowerCase()) ||
          it.uraian.toLowerCase().includes(cari.toLowerCase()),
      )
    : items
  const tampil = filtered.slice(0, 120)

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Template Kewenangan Klinis</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Kelola daftar acuan kewenangan klinis untuk setiap profesi. Asesi hanya dapat melihat
          dan mengusulkan kewenangan sesuai profesi masing-masing.
        </p>
      </div>

      <Card>
        <CardHeader className="flex-row items-start justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpenCheck className="h-5 w-5 text-primary" /> Daftar Profesi
            </CardTitle>
            <CardDescription>
              Profesi yang sudah memiliki daftar kewenangan klinis
            </CardDescription>
          </div>
          <Button onClick={() => fileRef.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <FileUp className="mr-1.5 h-4 w-4" />}
            Unggah Massal
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
          />
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
            </div>
          ) : profesiList.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              Belum ada template. Klik <strong>Unggah Massal</strong> untuk memuat daftar
              kewenangan klinis dari file Excel/CSV.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Profesi</TableHead>
                    <TableHead className="w-32">Jumlah Item</TableHead>
                    <TableHead className="w-28 text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {profesiList.map((p) => (
                    <TableRow key={p.profesi}>
                      <TableCell className="font-medium">{p.profesi}</TableCell>
                      <TableCell>{p.jumlah}</TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-red-600"
                          aria-label={`Hapus ${p.profesi}`}
                          onClick={() => setHapus(p)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Format file: Excel (.xlsx/.xls) atau CSV dengan kolom <strong>Kode</strong>,{' '}
            <strong>Daftar Tindakan Klinis</strong> (wajib) dan <strong>Tingkatan</strong>{' '}
            (opsional). Jika file memiliki beberapa sheet, Anda akan diminta memilih sheet.
          </p>
        </CardContent>
      </Card>

      {/* Dialog unggah massal */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Unggah Template Kewenangan Klinis</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            {sheetList.length > 1 && (
              <div className="space-y-1.5">
                <Label className="text-[13px]">Pilih sheet dari file</Label>
                <div className="flex flex-wrap gap-2">
                  {sheetList.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSheet(s)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium ${
                        sheet === s
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'bg-card text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="space-y-1.5">
              <Label className="text-[13px]">Nama profesi untuk daftar ini</Label>
              <Input
                value={profesi}
                onChange={(e) => setProfesi(e.target.value)}
                placeholder="Contoh: Dokter, Perawat, Apoteker, Ahli Gizi..."
                list="daftar-profesi"
              />
              <datalist id="daftar-profesi">
                {profesiList.map((p) => (
                  <option key={p.profesi} value={p.profesi} />
                ))}
              </datalist>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="timpa" checked={timpa} onCheckedChange={(v) => setTimpa(v === true)} />
              <Label htmlFor="timpa" className="text-[13px] font-normal">
                Ganti seluruh daftar profesi ini bila sudah ada (disarankan)
              </Label>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
              {infoParse || 'Memproses...'} — terdeteksi{' '}
              <strong className="text-foreground">{items.length}</strong> item valid.
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={cari}
                onChange={(e) => setCari(e.target.value)}
                placeholder="Cari kode / uraian untuk memeriksa data..."
                className="pl-9"
              />
            </div>
            <div className="max-h-72 overflow-auto rounded-lg border">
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
                  {tampil.map((it, i) => (
                    <TableRow key={it.kode + i}>
                      <TableCell>{i + 1}</TableCell>
                      <TableCell className="font-mono text-xs">{it.kode}</TableCell>
                      <TableCell className="text-xs leading-snug">{it.uraian}</TableCell>
                      <TableCell className="text-xs">{it.tingkatan || '—'}</TableCell>
                    </TableRow>
                  ))}
                  {tampil.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                        Tidak ada baris.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            {filtered.length > tampil.length && (
              <p className="text-xs text-muted-foreground">
                Menampilkan 120 dari {filtered.length} baris — semua baris tetap akan diunggah.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Batal
            </Button>
            <Button onClick={simpan} disabled={busy || items.length === 0 || !profesi.trim()}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Simpan Template ({items.length} item)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!hapus} onOpenChange={(o) => !o && setHapus(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus template {hapus?.profesi}?</AlertDialogTitle>
            <AlertDialogDescription>
              Seluruh {hapus?.jumlah} item kewenangan klinis profesi ini akan dihapus. Asesi
              profesi tersebut tidak akan melihat daftar acuan sampai template baru diunggah.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => hapus && hapusProfesi(hapus)}
            >
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
