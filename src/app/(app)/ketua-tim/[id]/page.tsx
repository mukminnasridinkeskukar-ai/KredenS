import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { requirePageRole } from '@/lib/role-guard'
import { DetailStaf, RiwayatStaf } from '@/components/kredens/staf/detail-staf'
import { KewenanganEditor } from '@/components/kredens/staf/kewenangan-editor'
import { RekomendasiTimForm } from '@/components/kredens/staf/rekomendasi-tim-form'

export default async function KetuaTimDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const user = await requirePageRole(['KETUA_TIM_KREDENSIAL'])
  const { id } = await params

  const p = await db.pengajuan.findUnique({
    where: { id },
    include: {
      user: { select: { nama: true, nip: true, jabatan: true, email: true } },
      formulir: true,
      kewenangan: { orderBy: { urutan: 'asc' } },
      rekomendasiTim: true,
      riwayat: { orderBy: { createdAt: 'asc' } },
    },
  })
  if (!p) notFound()

  const bisaEdit = ['PENILAIAN_TIM', 'REKOMENDASI_TIM'].includes(p.status)

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Penetapan Rekomendasi Tim</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {bisaEdit
            ? 'Koreksi penilaian bila perlu, lalu tetapkan kesimpulan rekomendasi tim kredensial.'
            : 'Pengajuan sudah melewati tahap tim kredensial — halaman ini hanya-lihat.'}
        </p>
      </div>

      <DetailStaf p={p} />
      <KewenanganEditor pengajuanId={p.id} baris={p.kewenangan} bisaEdit={bisaEdit} />
      {bisaEdit && (
        <RekomendasiTimForm
          pengajuanId={p.id}
          awal={p.rekomendasiTim}
          namaKetua={user.name ?? ''}
        />
      )}
      <RiwayatStaf riwayat={p.riwayat} />
    </div>
  )
}
