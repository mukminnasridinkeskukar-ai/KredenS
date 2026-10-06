import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireApiRole } from '@/lib/role-guard'
import { ROLE_DAFTAR_MANDIRI } from '@/lib/constants'

/**
 * GET /api/operator/akun?status=PENDING|AKTIF|DITOLAK|SEMUA
 * Daftar akun pendaftaran mandiri (Asesi / Asesor / Pimpinan Fasyankes)
 * untuk diverifikasi Operator Kredensial.
 */
export async function GET(req: NextRequest) {
  const guard = await requireApiRole(['OPERATOR_KREDENSIAL'])
  if (!guard.ok) return guard.response

  const status = (req.nextUrl.searchParams.get('status') ?? 'PENDING').toUpperCase()
  const where: Record<string, unknown> = { role: { in: [...ROLE_DAFTAR_MANDIRI] } }
  if (status !== 'SEMUA') where.statusAkun = status

  const [akun, ringkas] = await Promise.all([
    db.user.findMany({
      where,
      select: {
        id: true,
        nama: true,
        email: true,
        role: true,
        nip: true,
        instansi: true,
        telepon: true,
        statusAkun: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    db.user.groupBy({
      by: ['statusAkun'],
      where: { role: { in: [...ROLE_DAFTAR_MANDIRI] } },
      _count: { _all: true },
    }),
  ])

  const hitung = Object.fromEntries(ringkas.map((r) => [r.statusAkun, r._count._all]))
  return NextResponse.json({ akun, hitung })
}

/**
 * POST /api/operator/akun — verifikasi / tolak akun pendaftar.
 * Body: { userId, aksi: 'VERIFIKASI' | 'TOLAK' }
 */
export async function POST(req: NextRequest) {
  const guard = await requireApiRole(['OPERATOR_KREDENSIAL'])
  if (!guard.ok) return guard.response

  const body = await req.json().catch(() => null)
  const userId = String(body?.userId ?? '')
  const aksi = String(body?.aksi ?? '')

  if (!userId || !['VERIFIKASI', 'TOLAK'].includes(aksi)) {
    return NextResponse.json({ error: 'Parameter tidak lengkap' }, { status: 400 })
  }

  const user = await db.user.findUnique({ where: { id: userId } })
  if (!user || !(ROLE_DAFTAR_MANDIRI as readonly string[]).includes(user.role)) {
    return NextResponse.json({ error: 'Akun tidak ditemukan' }, { status: 404 })
  }

  const updated = await db.user.update({
    where: { id: userId },
    data: { statusAkun: aksi === 'VERIFIKASI' ? 'AKTIF' : 'DITOLAK' },
    select: { id: true, nama: true, email: true, statusAkun: true },
  })

  return NextResponse.json({
    ok: true,
    akun: updated,
    message:
      aksi === 'VERIFIKASI'
        ? `Akun ${updated.nama} telah diverifikasi dan dapat digunakan.`
        : `Akun ${updated.nama} ditolak.`,
  })
}
