import { requirePageRole } from '@/lib/role-guard'
import { db } from '@/lib/db'
import { DaftarStaf } from '@/components/kredens/staf/daftar-staf'
import { ROLE_LABELS } from '@/lib/constants'

export default async function PenilaianPage() {
  const user = await requirePageRole(['ASESOR', 'MITRA_BESTARI'])

  // Superadmin: akses penuh — semua pengajuan pada tahap penilaian tampil.
  // Asesor/mitra bestari: hanya pengajuan yang menetapkan mereka sebagai
  // salah satu dari tiga asesor penilai yang tampil.
  const fullAkses = user.role === 'SUPERADMIN'
  const daftar = await db.pengajuan.findMany({
    where: {
      status: { in: ['PENILAIAN_TIM', 'REKOMENDASI_TIM'] },
      ...(fullAkses ? {} : { asesorDitetapkan: { some: { asesorId: user.id } } }),
    },
    orderBy: { updatedAt: 'desc' },
    include: { user: { select: { nama: true, nip: true } } },
  })

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Penilaian Kewenangan Klinis</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {fullAkses
            ? 'Sebagai Superadmin Anda dapat membuka seluruh pengajuan pada tahap penilaian — termasuk yang tidak menetapkan Anda sebagai asesor penilai.'
            : `Sebagai ${ROLE_LABELS[user.role]}, telaah kewenangan klinis yang diusulkan asesi dan beri kode rekomendasi 1–4 pada setiap baris. Hanya pengajuan yang menetapkan Anda sebagai salah satu dari tiga asesor penilai yang tampil di sini.`}
        </p>
      </div>
      <DaftarStaf
        judul={fullAkses ? 'Seluruh Pengajuan Tahap Penilaian' : 'Pengajuan yang Anda Nilai'}
        deskripsi={
          fullAkses
            ? 'Semua pengajuan berstatus PENILAIAN TIM / REKOMENDASI TIM dapat dibuka untuk ditelaah.'
            : 'Penilaian hanya dapat diisi oleh tiga asesor yang ditetapkan operator, selama pengajuan berada pada tahap PENILAIAN TIM.'
        }
        daftar={daftar}
        detailBase="/penilaian"
        kosong={
          fullAkses
            ? 'Belum ada pengajuan pada tahap penilaian.'
            : 'Belum ada pengajuan yang menetapkan Anda sebagai asesor penilai.'
        }
        hintStatus="PENILAIAN TIM / REKOMENDASI TIM"
      />
    </div>
  )
}
