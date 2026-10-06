import { requirePageRole } from '@/lib/role-guard'
import { db } from '@/lib/db'
import { DaftarStaf } from '@/components/kredens/staf/daftar-staf'

export default async function PimpinanPage() {
  await requirePageRole(['PIMPINAN_FASYANKES'])

  const daftar = await db.pengajuan.findMany({
    where: { status: { in: ['KETETAPAN_KADIS', 'SURAT_PENUGASAN'] } },
    orderBy: { updatedAt: 'desc' },
    include: { user: { select: { nama: true, nip: true } } },
  })

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Surat Penugasan Klinis</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Terbitkan SPK berdasarkan ketetapan kewenangan klinis dari Dinas Kesehatan, lalu tandai
          proses kredensial selesai.
        </p>
      </div>
      <DaftarStaf
        judul="Pengajuan Menunggu SPK"
        deskripsi="SPK hanya terbit setelah Kepala Dinas menerbitkan surat rekomendasi (tahap KETETAPAN KADIS)."
        daftar={daftar}
        detailBase="/pimpinan"
        kosong="Belum ada pengajuan yang menunggu penerbitan SPK."
        hintStatus="KETETAPAN KADIS / SURAT PENUGASAN"
      />
    </div>
  )
}
