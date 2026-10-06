import { requirePageRole } from '@/lib/role-guard'
import { db } from '@/lib/db'
import { DaftarStaf } from '@/components/kredens/staf/daftar-staf'

export default async function KetuaTimPage() {
  await requirePageRole(['KETUA_TIM_KREDENSIAL'])

  const daftar = await db.pengajuan.findMany({
    where: { status: { in: ['PENILAIAN_TIM', 'REKOMENDASI_TIM'] } },
    orderBy: { updatedAt: 'desc' },
    include: { user: { select: { nama: true, nip: true } } },
  })

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Rekomendasi Tim Kredensial</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Pastikan seluruh kewenangan sudah dinilai tim, lalu tetapkan kesimpulan rekomendasi untuk
          diteruskan kepada Kepala Dinas Kesehatan.
        </p>
      </div>
      <DaftarStaf
        judul="Pengajuan Tahap Penilaian & Rekomendasi"
        deskripsi="Rekomendasi dapat ditetapkan selama pengajuan berada pada tahap PENILAIAN TIM."
        daftar={daftar}
        detailBase="/ketua-tim"
        kosong="Belum ada pengajuan yang siap ditetapkan rekomendasinya."
        hintStatus="PENILAIAN TIM / REKOMENDASI TIM"
      />
    </div>
  )
}
