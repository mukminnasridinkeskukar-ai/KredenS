import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { NextResponse } from 'next/server'

type SessionUser = { id: string; email: string; name: string; role: string }

/** Sesi untuk halaman server; redirect ke /login bila belum masuk. */
export async function getAuthSession(): Promise<SessionUser> {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) redirect('/login')
  return session.user as SessionUser
}

/** SUPERADMIN adalah pengguna dengan akses penuh: lolos di semua guard halaman
 * dan API. Dengan begitu seluruh modul staf (verifikasi berkas, penilaian,
 * rekomendasi tim, ketetapan kadis, SPK, jadwal) serta seluruh datanya dapat
 * dibuka superadmin tanpa perlu mendaftarkan rolenya satu per satu. */
export function isSuperadmin(role: string): boolean {
  return role === 'SUPERADMIN'
}

/** Guard halaman: pastikan role termasuk daftar; selain itu kembali ke dashboard. */
export async function requirePageRole(allowed: string[]): Promise<SessionUser> {
  const user = await getAuthSession()
  if (!isSuperadmin(user.role) && !allowed.includes(user.role)) redirect('/dashboard')
  return user
}

/** Guard API: pastikan role termasuk daftar; selain itu tolak 403. */
export async function requireApiRole(
  allowed: string[]
): Promise<{ ok: true; user: SessionUser } | { ok: false; response: NextResponse }> {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return { ok: false, response: NextResponse.json({ error: 'Tidak terautentikasi' }, { status: 401 }) }
  }
  const user = session.user as SessionUser
  if (!isSuperadmin(user.role) && !allowed.includes(user.role)) {
    return { ok: false, response: NextResponse.json({ error: 'Peran Anda tidak berwenang untuk aksi ini' }, { status: 403 }) }
  }
  return { ok: true, user }
}

export const ROLE_PENILAI = ['ASESOR', 'MITRA_BESTARI', 'KETUA_TIM_KREDENSIAL']
