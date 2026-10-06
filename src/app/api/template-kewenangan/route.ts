import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireSession } from '@/lib/api-guard'

/**
 * GET /api/template-kewenangan[?profesi=Nama%20Profesi]
 * Daftar acuan kewenangan klinis.
 * - ASESI: otomatis memakai jenisProfesi pada biodata (Riwayat Hidup).
 * - Role lain: boleh menyebut ?profesi= untuk melihat daftar profesi lain.
 */
export async function GET(req: NextRequest) {
  const guard = await requireSession()
  if (!guard.ok) return guard.response
  const role = guard.session.user.role

  let profesi: string | null = null
  if (role === 'ASESI') {
    const profile = await db.asesiProfile.findUnique({
      where: { userId: guard.session.user.id },
      select: { jenisProfesi: true },
    })
    profesi = profile?.jenisProfesi?.trim() || null
  } else {
    const q = req.nextUrl.searchParams.get('profesi')?.trim()
    if (q) profesi = q
  }

  if (!profesi) {
    return NextResponse.json({
      profesi: null,
      tersedia: false,
      items: [],
      pesan:
        'Profesi Anda belum terisi. Lengkapi kolom "Jenis Profesi" pada menu Biodata > Riwayat Hidup, lalu daftar kewenangan klinis profesi Anda akan tampil di sini.',
    })
  }

  const items = await db.templateKewenangan.findMany({
    where: { profesi },
    orderBy: { urutan: 'asc' },
    select: { id: true, kode: true, uraian: true, tingkatan: true },
  })

  return NextResponse.json({ profesi, tersedia: items.length > 0, items })
}
