import { db } from '@/lib/db'
import { redirect } from 'next/navigation'
import { Download, Eye, FileCheck2 } from 'lucide-react'
import { getAuthSession } from '@/lib/role-guard'
import { DaftarStaf } from '@/components/kredens/staf/daftar-staf'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { StatusBadge } from '@/components/kredens/status-badge'
import { formatTanggal } from '@/lib/format'

export const metadata = { title: 'Semua Pengajuan — KREDENS' }

const LABEL_DOKUMEN: Record<string, string> = {
  SPK: 'Surat Penugasan Klinis (SPK)',
  RKK: 'Rincian Kewenangan Klinis (RKK)',
}

const KELAS_BADGE_JENIS: Record<string, string> = {
  SPK: 'gap-1 border-emerald-300 bg-emerald-50 text-emerald-700',
  RKK: 'gap-1 border-sky-300 bg-sky-50 text-sky-700',
}

/**
 * Akses penuh data (1/2): seluruh pengajuan dari seluruh asesi, semua status
 * — termasuk draf yang belum dikirim — untuk dilihat superadmin.
 * Ditambah panel "Dokumen Pindaian Masuk": seluruh SPK & RKK yang sudah
 * diunggah pimpinan fasyankes / ketua tim, dapat dilihat & diunduh langsung.
 */
export default async function SemuaDataPage() {
  const session = await getAuthSession()
  if (session.role !== 'SUPERADMIN') redirect('/dashboard')

  const daftar = await db.pengajuan.findMany({
    orderBy: { updatedAt: 'desc' },
    include: {
      user: { select: { nama: true, nip: true } },
      dokumen: { select: { id: true, jenis: true } },
    },
  })

  // Panel dokumen masuk: ringkasan lintas pengajuan (isi file TIDAK dimuat —
  // hanya metadata; unduhan tetap lewat /api/dokumen/[id]).
  const semuaDokumen = await db.dokumenPengajuan.findMany({
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      jenis: true,
      namaFile: true,
      tipeFile: true,
      ukuran: true,
      diunggahOleh: true,
      updatedAt: true,
      pengajuan: {
        select: { kode: true, status: true, user: { select: { nama: true } } },
      },
    },
  })
  const dokumenTampil = semuaDokumen.slice(0, 10)

  const hitung = daftar.reduce<Record<string, number>>((acc, p) => {
    acc[p.status] = (acc[p.status] ?? 0) + 1
    return acc
  }, {})

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Semua Pengajuan</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Seluruh data pengajuan kredensial dari seluruh asesi pada semua tahap — termasuk draf
          yang belum dikirim. Buka salah satu untuk melihat rincian lengkapnya, atau unduh pindaian
          SPK/RKK langsung dari panel Dokumen Pindaian Masuk di bawah.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {Object.entries(hitung).map(([status, n]) => (
          <span
            key={status}
            className="rounded-full border bg-muted/40 px-3 py-1 text-xs font-medium text-muted-foreground"
          >
            {status.replaceAll('_', ' ')}: <span className="font-bold text-foreground">{n}</span>
          </span>
        ))}
      </div>

      <DaftarStaf
        judul={`Total ${daftar.length} pengajuan`}
        daftar={daftar}
        detailBase="/semua-data"
        kosong="Belum ada pengajuan apa pun di platform."
        tampilkanDokumenSemua
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            Dokumen Pindaian Masuk (SPK &amp; RKK)
            <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-700">
              <FileCheck2 className="h-3.5 w-3.5" /> {semuaDokumen.length} terunggah
            </Badge>
          </CardTitle>
          <CardDescription>
            Pindaian yang diunggah pimpinan fasyankes (SPK) serta Ketua Tim / Kepala Dinas (RKK)
            dari seluruh pengajuan — urut dari yang terbaru. Dokumen yang sama juga dapat diunduh
            asesi pemilik pengajuan dari akunnya.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {dokumenTampil.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              Belum ada dokumen pindaian terunggah di platform. Dokumen SPK muncul setelah pimpinan
              fasyankes mengunggahnya (mulai tahap Ketetapan Kadis), dan dokumen RKK setelah Ketua
              Tim / Kepala Dinas mengunggahnya.
            </p>
          ) : (
            <ul className="space-y-3">
              {dokumenTampil.map((d) => (
                <li
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 p-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="outline"
                        className={KELAS_BADGE_JENIS[d.jenis] ?? 'gap-1 border-border bg-muted text-foreground'}
                      >
                        <FileCheck2 className="h-3.5 w-3.5" /> {d.jenis}
                      </Badge>
                      <p className="text-sm font-semibold">
                        {LABEL_DOKUMEN[d.jenis] ?? d.jenis}
                      </p>
                      <StatusBadge status={d.pengajuan.status} />
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {d.pengajuan.kode} · {d.pengajuan.user?.nama ?? '—'} · {d.namaFile} ·{' '}
                      {(d.ukuran / 1024).toFixed(0)} KB · Diunggah {formatTanggal(String(d.updatedAt))}
                      {d.diunggahOleh ? ` oleh ${d.diunggahOleh}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button asChild variant="outline" size="sm" className="min-h-[36px]">
                      <a href={`/api/dokumen/${d.id}`} target="_blank" rel="noopener noreferrer">
                        <Eye className="h-4 w-4" /> Lihat
                      </a>
                    </Button>
                    <Button asChild size="sm" className="min-h-[36px]">
                      <a href={`/api/dokumen/${d.id}?unduh=1`}>
                        <Download className="h-4 w-4" /> Unduh
                      </a>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {semuaDokumen.length > dokumenTampil.length && (
            <p className="mt-3 text-center text-xs text-muted-foreground">
              Menampilkan {dokumenTampil.length} terbaru dari {semuaDokumen.length} dokumen.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
