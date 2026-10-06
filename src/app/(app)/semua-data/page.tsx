import { db } from '@/lib/db'
import { redirect } from 'next/navigation'
import { getAuthSession } from '@/lib/role-guard'
import { DaftarStaf } from '@/components/kredens/staf/daftar-staf'

export const metadata = { title: 'Semua Pengajuan — KREDENS' }

/**
 * Akses penuh data (1/2): seluruh pengajuan dari seluruh asesi, semua status
 * — termasuk draf yang belum dikirim — untuk dilihat superadmin.
 */
export default async function SemuaDataPage() {
  const session = await getAuthSession()
  if (session.role !== 'SUPERADMIN') redirect('/dashboard')

  const daftar = await db.pengajuan.findMany({
    orderBy: { updatedAt: 'desc' },
    include: { user: { select: { nama: true, nip: true } } },
  })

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
          yang belum dikirim. Buka salah satu untuk melihat rincian lengkapnya.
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
      />
    </div>
  )
}
