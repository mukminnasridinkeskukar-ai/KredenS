import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireSession } from '@/lib/api-guard'
import { verifyPassword, hashPassword } from '@/lib/password'

// GET /api/akun — info akun
export async function GET() {
  const guard = await requireSession()
  if (!guard.ok) return guard.response
  const user = await db.user.findUnique({
    where: { id: guard.session.user.id },
    select: {
      id: true,
      nama: true,
      email: true,
      role: true,
      nip: true,
      jabatan: true,
      instansi: true,
      telepon: true,
      createdAt: true,
    },
  })
  return NextResponse.json(user)
}

// PUT /api/akun — perbarui profil akun
export async function PUT(req: NextRequest) {
  const guard = await requireSession()
  if (!guard.ok) return guard.response
  const body = await req.json()
  const user = await db.user.update({
    where: { id: guard.session.user.id },
    data: {
      nama: body.nama ?? undefined,
      telepon: body.telepon ?? null,
    },
    select: { id: true, nama: true, email: true, role: true, telepon: true },
  })
  return NextResponse.json(user)
}
