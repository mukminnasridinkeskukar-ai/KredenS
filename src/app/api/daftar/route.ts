import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { hashPassword } from '@/lib/password'
import { ROLE_DAFTAR_MANDIRI } from '@/lib/constants'

/**
 * POST /api/daftar — pendaftaran akun mandiri.
 * Terbuka hanya untuk role: ASESI, ASESOR, PIMPINAN_FASYANKES.
 * Akun baru berstatus PENDING sampai diverifikasi Operator Kredensial.
 */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Format permintaan tidak valid' }, { status: 400 })
  }

  const nama = String(body.nama ?? '').trim()
  const email = String(body.email ?? '').trim().toLowerCase()
  const password = String(body.password ?? '')
  const konfirmasi = String(body.konfirmasi ?? '')
  const role = String(body.role ?? '').trim()
  const instansi = String(body.instansi ?? '').trim()
  const telepon = String(body.telepon ?? '').trim()

  if (nama.length < 3) {
    return NextResponse.json({ error: 'Nama lengkap wajib diisi (minimal 3 karakter)' }, { status: 400 })
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Format email tidak valid' }, { status: 400 })
  }
  if (password.length < 8) {
    return NextResponse.json({ error: 'Kata sandi minimal 8 karakter' }, { status: 400 })
  }
  if (password !== konfirmasi) {
    return NextResponse.json({ error: 'Konfirmasi kata sandi tidak sama' }, { status: 400 })
  }
  const roleValid = (ROLE_DAFTAR_MANDIRI as readonly string[]).includes(role)
  if (!roleValid) {
    return NextResponse.json(
      { error: 'Peran pendaftaran harus salah satu dari: Asesi, Asesor, atau Pimpinan Fasyankes' },
      { status: 400 },
    )
  }

  const ada = await db.user.findUnique({ where: { email } })
  if (ada) {
    return NextResponse.json(
      { error: 'Email sudah terdaftar. Gunakan email lain atau hubungi operator.' },
      { status: 409 },
    )
  }

  await db.user.create({
    data: {
      email,
      passwordHash: hashPassword(password),
      nama,
      role,
      instansi: instansi || null,
      telepon: telepon || null,
      statusAkun: 'PENDING',
    },
  })

  return NextResponse.json(
    {
      ok: true,
      message:
        'Pendaftaran berhasil. Akun Anda akan aktif setelah diverifikasi Operator Kredensial.',
    },
    { status: 201 },
  )
}
