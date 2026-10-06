'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from 'sonner'
import { Check, Loader2, UserCheck, Users } from 'lucide-react'
import { ROLE_LABELS } from '@/lib/constants'

type KandidatAsesor = {
  id: string
  nama: string
  email: string
  nip: string | null
  jabatan: string | null
  instansi: string | null
  role: string
}

const WAJIB = 3

/**
 * Dialog penetapan tiga asesor penilai.
 * Dipakai untuk aksi VERIFIKASI_LANJUT (lolos verifikasi) dan TETAPKAN_ASESOR
 * (penyesuaian pada tahap penilaian tim).
 */
export function AsesorPickerDialog({
  open,
  onOpenChange,
  pengajuanId,
  aksi,
  preselected = [],
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  pengajuanId: string
  aksi: 'VERIFIKASI_LANJUT' | 'TETAPKAN_ASESOR'
  preselected?: string[]
}) {
  const router = useRouter()
  const [daftar, setDaftar] = useState<KandidatAsesor[]>([])
  const [terpilih, setTerpilih] = useState<string[]>(preselected)
  const [memuat, setMemuat] = useState(false)
  const [menyimpan, setMenyimpan] = useState(false)

  const muat = useCallback(async () => {
    setMemuat(true)
    try {
      const res = await fetch('/api/staf/asesor')
      const data = await res.json().catch(() => null)
      if (!res.ok || !Array.isArray(data)) {
        toast.error(data?.error ?? 'Gagal memuat daftar asesor')
        return
      }
      setDaftar(data)
    } catch {
      toast.error('Terjadi kesalahan jaringan')
    } finally {
      setMemuat(false)
    }
  }, [])

  useEffect(() => {
    if (open) {
      setTerpilih(preselected)
      muat()
    }
  }, [open, muat, preselected])

  function pilih(id: string) {
    setTerpilih((sebelum) => {
      if (sebelum.includes(id)) return sebelum.filter((x) => x !== id)
      if (sebelum.length >= WAJIB) {
        toast.info(`Maksimal ${WAJIB} asesor — hapus pilihan lain terlebih dahulu`)
        return sebelum
      }
      return [...sebelum, id]
    })
  }

  async function simpan() {
    if (terpilih.length !== WAJIB) {
      toast.error(`Pilih tepat ${WAJIB} asesor penilai`)
      return
    }
    setMenyimpan(true)
    try {
      const res = await fetch('/api/staf/pengajuan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pengajuanId, aksi, asesorIds: terpilih }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error ?? 'Gagal menetapkan asesor')
        return
      }
      toast.success(
        aksi === 'VERIFIKASI_LANJUT'
          ? 'Berkas lolos verifikasi — pengajuan diteruskan ke tiga asesor penilai'
          : 'Tiga asesor penilai berhasil diperbarui'
      )
      onOpenChange(false)
      router.refresh()
    } catch {
      toast.error('Terjadi kesalahan jaringan')
    } finally {
      setMenyimpan(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            {aksi === 'VERIFIKASI_LANJUT'
              ? 'Tetapkan Tiga Asesor Penilai'
              : 'Ubah Tiga Asesor Penilai'}
          </DialogTitle>
          <DialogDescription>
            Berkas dinyatakan lengkap. Pilih{' '}
            <span className="font-semibold text-foreground">tepat 3 asesor</span> — hanya ketiganya
            yang dapat melakukan penilaian pada pengajuan ini.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
          {memuat ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Memuat daftar asesor…
            </div>
          ) : daftar.length === 0 ? (
            <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              Belum ada asesor aktif. Tambahkan akun dengan peran Asesor atau Mitra Bestari
              terlebih dahulu (minimal 3 orang).
            </div>
          ) : (
            daftar.map((a) => {
              const aktif = terpilih.includes(a.id)
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => pilih(a.id)}
                  className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                    aktif
                      ? 'border-primary bg-primary/5'
                      : 'bg-background hover:border-primary/40 hover:bg-muted/40'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                      aktif ? 'border-primary bg-primary text-primary-foreground' : 'bg-background'
                    }`}
                  >
                    {aktif && <Check className="h-3.5 w-3.5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{a.nama}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {a.jabatan || ROLE_LABELS[a.role] || a.role}
                      {a.instansi ? ` · ${a.instansi}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full border bg-muted/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {ROLE_LABELS[a.role] ?? a.role}
                  </span>
                </button>
              )
            })
          )}
        </div>

        <DialogFooter className="mt-2 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Dipilih:{' '}
            <span
              className={`font-bold ${
                terpilih.length === WAJIB ? 'text-primary' : 'text-amber-600'
              }`}
            >
              {terpilih.length}/{WAJIB}
            </span>
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={menyimpan}>
              Batal
            </Button>
            <Button onClick={simpan} disabled={menyimpan || terpilih.length !== WAJIB}>
              {menyimpan ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <UserCheck className="mr-2 h-4 w-4" />
              )}
              {aksi === 'VERIFIKASI_LANJUT' ? 'Lolos & Kirim ke 3 Asesor' : 'Simpan Penetapan'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
