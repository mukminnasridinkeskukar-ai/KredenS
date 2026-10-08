import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, Download, Eye } from 'lucide-react'
import { db } from '@/lib/db'
import { getAuthSession } from '@/lib/role-guard'
import { DetailStaf, RiwayatStaf, KartuAsesorPenilai } from '@/components/kredens/staf/detail-staf'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatTanggal } from '@/lib/format'

export const metadata = { title: 'Rincian Pengajuan — KREDENS' }

/**
 * Akses penuh data (2/2): rincian lengkap satu pengajuan apa pun, apa pun
 * status dan pemiliknya — tampilan baca-saja. Aksi proses tetap dilakukan
 * melalui modul staf per tahap (Verifikasi Berkas, Penilaian, dst.).
 */
export default async function SemuaDataDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await getAuthSession()
  if (session.role !== 'SUPERADMIN') redirect('/dashboard')
  const { id } = await params

  const p = await db.pengajuan.findUnique({
    where: { id },
    include: {
      user: { select: { nama: true, nip: true, jabatan: true, email: true } },
      formulir: true,
      kewenangan: { orderBy: { urutan: 'asc' } },
      riwayat: { orderBy: { createdAt: 'asc' } },
      rekomendasiTim: true,
      rekomendasiKadis: true,
      spk: true,
      dokumen: {
        select: {
          id: true,
          jenis: true,
          namaFile: true,
          tipeFile: true,
          ukuran: true,
          diunggahOleh: true,
          createdAt: true,
        },
      },
      penugasanAsesor: {
        orderBy: { createdAt: 'asc' },
        include: {
          asesor: { select: { id: true, nama: true, email: true, jabatan: true, instansi: true } },
        },
      },
    },
  })
  if (!p) notFound()

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Rincian Pengajuan</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tampilan baca-saja seluruh isi pengajuan: biodata singkat, formulir, rincian kewenangan
            klinis, hingga dokumen hasil proses.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/semua-data">
            <ArrowLeft className="h-4 w-4" /> Kembali ke daftar
          </Link>
        </Button>
      </div>

      <DetailStaf p={p} />

      <Card>
        <CardHeader>
          <CardTitle>Dokumen Pindaian (SPK &amp; RKK)</CardTitle>
          <CardDescription>
            Pindaian yang diunggah pimpinan fasyankes (SPK) serta Ketua Tim / Kepala Dinas (RKK).
            Dokumen yang sama dapat diunduh oleh asesi pemilik pengajuan dari akunnya.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {p.dokumen.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              Belum ada dokumen pindaian terunggah untuk pengajuan ini. Dokumen SPK muncul setelah
              pimpinan fasyankes mengunggahnya (mulai tahap Ketetapan Kadis), dan dokumen RKK setelah
              Ketua Tim / Kepala Dinas mengunggahnya.
            </p>
          ) : (
            <ul className="space-y-3">
              {p.dokumen.map((d) => (
                <li
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 p-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {d.jenis === 'SPK'
                        ? 'Surat Penugasan Klinis (SPK)'
                        : 'Rincian Kewenangan Klinis (RKK)'}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {d.namaFile} · {(d.ukuran / 1024).toFixed(0)} KB · Diunggah{' '}
                      {formatTanggal(String(d.createdAt))}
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
        </CardContent>
      </Card>

      <KartuAsesorPenilai penugasan={p.penugasanAsesor} />

      <RiwayatStaf riwayat={p.riwayat} />
    </div>
  )
}
