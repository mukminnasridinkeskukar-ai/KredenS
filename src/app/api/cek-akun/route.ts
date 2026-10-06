import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { verifyPassword } from '@/lib/password'

/**
 * POST /api/cek-akun — membantu halaman login menampilkan pesan yang tepat.
 * Mengembalikan status spesifik HANYA bila email + kata sandi cocok,
 * sehingga tidak membuka celah pembobolan (menebak email terdaftar).
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  const email = String(body?.email ?? '').trim().toLowerCase()
  const kataSandi = String(body?.kataSandi ?? '')

  if (!email || !kataSandi) {
    return NextResponse.json({ status: 'TIDAK_COCOK' })
  }

  const user = await db.user.findUnique({ where: { email } })
  if (!user || !verifyPassword(kataSandi, user.passwordHash)) {
    return NextResponse.json({ status: 'TIDAK_COCOK' })
  }

  if (!user.isActive) {
    return NextResponse.json({ status: 'BELUM_VERIFIKASI' })
  }

  return NextResponse.json({ status: 'AKTIF' })
}
