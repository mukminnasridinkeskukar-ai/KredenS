'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { CheckCircle2, ClipboardCheck, RotateCcw, Stamp, UserCog } from 'lucide-react'
import { AsesorPickerDialog } from '@/components/kredens/staf/asesor-picker-dialog'

type Aksi =
  | 'MULAI_VERIFIKASI'
  | 'VERIFIKASI_LANJUT'
  | 'KEMBALIKAN_DRAF'
  | 'TETAPKAN_ASESOR'
  | 'TANDAI_SELESAI'

/** Aksi yang membuka dialog penetapan tiga asesor penilai sebelum diproses. */
const AKSI_PAKAI_ASESOR: Aksi[] = ['VERIFIKASI_LANJUT', 'TETAPKAN_ASESOR']

const LABEL: Record<
  Aksi,
  { teks: string; icon: React.ElementType; variant?: 'default' | 'outline' | 'destructive' }
> = {
  MULAI_VERIFIKASI: { teks: 'Mulai Verifikasi Berkas', icon: ClipboardCheck },
  VERIFIKASI_LANJUT: { teks: 'Lolos Verifikasi — Lanjut ke Penilaian Tim', icon: CheckCircle2 },
  KEMBALIKAN_DRAF: { teks: 'Kembalikan ke Asesi (Draf)', icon: RotateCcw, variant: 'outline' },
  TETAPKAN_ASESOR: { teks: 'Tetapkan / Ubah Tiga Asesor Penilai', icon: UserCog, variant: 'outline' },
  TANDAI_SELESAI: { teks: 'Tandai Proses Selesai', icon: Stamp },
}

export function StatusAksi({
  pengajuanId,
  aksiList,
  asesorTerpilih = [],
}: {
  pengajuanId: string
  aksiList: Aksi[]
  /** Penetapan asesor saat ini — dipakai sebagai pilihan awal saat mengubah penetapan. */
  asesorTerpilih?: string[]
}) {
  const router = useRouter()
  const [loading, setLoading] = useState<string | null>(null)
  const [dialogAksi, setDialogAksi] = useState<Aksi | null>(null)

  async function jalankan(aksi: Aksi) {
    setLoading(aksi)
    try {
      const res = await fetch('/api/staf/pengajuan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pengajuanId, aksi }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error ?? 'Gagal memproses aksi')
        return
      }
      toast.success('Status pengajuan berhasil diperbarui')
      router.refresh()
    } catch {
      toast.error('Terjadi kesalahan jaringan')
    } finally {
      setLoading(null)
    }
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {aksiList.map((a) => {
          const l = LABEL[a]
          const Icon = l.icon
          const pakaiAsesor = AKSI_PAKAI_ASESOR.includes(a)
          return (
            <Button
              key={a}
              variant={l.variant ?? 'default'}
              onClick={() => (pakaiAsesor ? setDialogAksi(a) : jalankan(a))}
              disabled={loading != null}
            >
              <Icon className="mr-2 h-4 w-4" />
              {loading === a ? 'Memproses…' : l.teks}
            </Button>
          )
        })}
      </div>

      {dialogAksi && (
        <AsesorPickerDialog
          open
          onOpenChange={(v) => !v && setDialogAksi(null)}
          pengajuanId={pengajuanId}
          aksi={dialogAksi === 'VERIFIKASI_LANJUT' ? 'VERIFIKASI_LANJUT' : 'TETAPKAN_ASESOR'}
          preselected={asesorTerpilih}
        />
      )}
    </>
  )
}
