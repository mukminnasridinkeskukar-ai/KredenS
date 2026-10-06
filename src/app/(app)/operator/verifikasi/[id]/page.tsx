import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { requirePageRole } from '@/lib/role-guard'
import { DetailStaf, RiwayatStaf } from '@/components/kredens/staf/detail-staf'
import { StatusAksi } from '@/components/kredens/staf/status-aksi'
import { AsesorDitetapkanPanel } from '@/components/kredens/staf/asesor-ditetapkan-panel'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default async function OperatorVerifikasiDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requirePageRole(['OPERATOR_KREDENSIAL'])
  const { id } = await params

  const p = await db.pengajuan.findUnique({
    where: { id },
    include: {
      user: { select: { nama: true, nip: true, jabatan: true, email: true } },
      formulir: true,
      kewenangan: { orderBy: { urutan: 'asc' } },
      riwayat: { orderBy: { createdAt: 'asc' } },
      asesorDitetapkan: {
        orderBy: { createdAt: 'asc' },
        include: { asesor: { select: { nama: true, jabatan: true, role: true } } },
      },
    },
  })
  if (!p) notFound()

  const aksi =
    p.status === 'DIAJUKAN'
      ? (['MULAI_VERIFIKASI', 'VERIFIKASI_LANJUT', 'KEMBALIKAN_DRAF'] as const)
      : p.status === 'VERIFIKASI'
        ? (['VERIFIKASI_LANJUT', 'KEMBALIKAN_DRAF'] as const)
        : p.status === 'PENILAIAN_TIM'
          ? (['TETAPKAN_ASESOR'] as const)
          : p.status === 'SURAT_PENUGASAN'
            ? (['TANDAI_SELESAI'] as const)
            : null

  const tampilkanPanelAsesor = ['PENILAIAN_TIM', 'REKOMENDASI_TIM'].includes(p.status)

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Telaah Berkas Pengajuan</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Verifikasi kelengkapan dokumen, lalu tetapkan tiga asesor penilai sebelum meneruskan ke
          tim kredensial.
        </p>
      </div>

      <DetailStaf p={p} />

      {tampilkanPanelAsesor && (
        <AsesorDitetapkanPanel ditetapkan={p.asesorDitetapkan} />
      )}

      {aksi && (
        <Card>
          <CardHeader>
            <CardTitle>Aksi Operator</CardTitle>
            <CardDescription>
              {p.status === 'DIAJUKAN' &&
                'Mulai verifikasi untuk menandai berkas sedang diperiksa, atau langsung menyetujui bila kelengkapan sudah terlihat jelas. Persetujuan akan meminta Anda memilih tepat 3 asesor penilai.'}
              {p.status === 'VERIFIKASI' &&
                'Tetapkan hasil verifikasi: lolos ke penilaian tim dengan memilih tepat 3 asesor penilai, atau dikembalikan ke asesi untuk dilengkapi.'}
              {p.status === 'PENILAIAN_TIM' &&
                'Sesuaikan penetapan tiga asesor penilai bila salah satu asesor tidak dapat bertugas.'}
              {p.status === 'SURAT_PENUGASAN' &&
                'SPK sudah diterbitkan Pimpinan Fasyankes. Tandai proses kredensial selesai setelah memastikan seluruh dokumen terbit.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StatusAksi
              pengajuanId={p.id}
              aksiList={[...aksi]}
              asesorTerpilih={p.asesorDitetapkan.map((d) => d.asesorId)}
            />
          </CardContent>
        </Card>
      )}

      <RiwayatStaf riwayat={p.riwayat} />
    </div>
  )
}
