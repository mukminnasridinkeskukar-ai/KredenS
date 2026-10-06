import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireApiRole, ROLE_ASESOR_PENILAI } from '@/lib/role-guard'

// GET /api/staf/asesor — daftar asesor aktif yang dapat ditetapkan operator
// sebagai salah satu dari tiga asesor penilai sebuah pengajuan.
export async function GET() {
  const guard = await requireApiRole(['OPERATOR_KREDENSIAL'])
  if (!guard.ok) return guard.response

  const daftar = await db.user.findMany({
    where: { role: { in: ROLE_ASESOR_PENILAI }, isActive: true },
    orderBy: [{ role: 'asc' }, { nama: 'asc' }],
    select: {
      id: true,
      nama: true,
      email: true,
      nip: true,
      jabatan: true,
      instansi: true,
      role: true,
    },
  })
  return NextResponse.json(daftar)
}
