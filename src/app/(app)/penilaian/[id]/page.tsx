import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { requirePageRole } from '@/lib/role-guard'
import { DetailStaf, RiwayatStaf } from '@/components/kredens/staf/detail-staf'
import { KewenanganEditor } from '@/components/kredens/staf/kewenangan-editor'
import { AsesorDitetapkanPanel } from '@/components/kredens/staf/asesor-ditetapkan-panel'

export default async function PenilaianDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const user = await requirePageRole(['ASESOR', 'MITRA_BESTARI'])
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

  // Hanya tiga asesor yang ditetapkan operator dapat membuka lembar penilaian;
  // SUPERADMIN memiliki akses penuh ke semua lembar penilaian.
  const ditugaskan = p.asesorDitetapkan.some((d) => d.asesorId === user.id)
  if (!ditugaskan && user.role !== 'SUPERADMIN') notFound()

  const bisaEdit = p.status === 'PENILAIAN_TIM'

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Lembar Penilaian</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {bisaEdit
            ? 'Isi kode rekomendasi untuk setiap kewenangan, lalu simpan. Ketua tim yang akan menetapkan kesimpulan akhir.'
            : 'Pengajuan sudah melewati tahap penilaian — lembar ini hanya-lihat.'}
        </p>
      </div>

      <DetailStaf p={p} />
      <AsesorDitetapkanPanel ditetapkan={p.asesorDitetapkan} userId={user.id} />
      <KewenanganEditor pengajuanId={p.id} baris={p.kewenangan} bisaEdit={bisaEdit} />
      <RiwayatStaf riwayat={p.riwayat} />
    </div>
  )
}
