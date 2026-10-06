import { redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { getAuthSession } from '@/lib/role-guard'
import { KelolaAkunManager } from '@/components/kredens/superadmin/kelola-akun-manager'
import { TempatKerjaManager } from '@/components/kredens/superadmin/tempat-kerja-manager'

export const metadata = { title: 'Kelola Akun — KREDENS' }

export default async function KelolaAkunPage() {
  const session = await getAuthSession()
  if (session.role !== 'SUPERADMIN') redirect('/dashboard')

  const daftar = await db.user.findMany({
    orderBy: [{ isActive: 'asc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      nama: true,
      email: true,
      role: true,
      nip: true,
      jabatan: true,
      instansi: true,
      telepon: true,
      isActive: true,
      createdAt: true,
      tempatKerja: { select: { nama: true } },
      _count: { select: { pengajuan: true } },
    },
  })

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Kelola Akun</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Akses penuh atas seluruh akun platform: verifikasi pendaftaran mandiri, aktifkan atau
          nonaktifkan, ubah peran dan data, reset kata sandi, hingga hapus akun.
        </p>
      </div>
      <KelolaAkunManager daftar={daftar} selfId={session.id} />
      <TempatKerjaManager />
    </div>
  )
}
