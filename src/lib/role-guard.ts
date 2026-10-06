import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { NextResponse } from 'next/server'

type SessionUser = { id: string; email: string; name: string; role: string }

/** Role dengan akses penuh: dapat membuka seluruh halaman dan API modul mana pun. */
export const ROLE_FULL_AKSES = ['SUPERADMIN']

function bolehMasuk(role: string, allowed: string[]): boolean {
  return allowed.includes(role) || ROLE_FULL_AKSES.includes(role)
}

/** Sesi untuk halaman server; redirect ke /login bila belum masuk. */
export async function getAuthSession(): Promise<SessionUser> {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) redirect('/login')
  return session.user as SessionUser
}

/** Guard halaman: pastikan role termasuk daftar; selain itu kembali ke dashboard.
 *  SUPERADMIN melewati pemeriksaan ini (akses penuh ke seluruh modul). */
export async function requirePageRole(allowed: string[]): Promise<SessionUser> {
  const user = await getAuthSession()
  if (!bolehMasuk(user.role, allowed)) redirect('/dashboard')
  return user
}

/** Guard API: pastikan role termasuk daftar; selain itu tolak 403.
 *  SUPERADMIN melewati pemeriksaan ini (akses penuh ke seluruh modul). */
export async function requireApiRole(
  allowed: string[]
): Promise<{ ok: true; user: SessionUser } | { ok: false; response: NextResponse }> {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return { ok: false, response: NextResponse.json({ error: 'Tidak terautentikasi' }, { status: 401 }) }
  }
  const user = session.user as SessionUser
  if (!bolehMasuk(user.role, allowed)) {
    return { ok: false, response: NextResponse.json({ error: 'Peran Anda tidak berwenang untuk aksi ini' }, { status: 403 }) }
  }
  return { ok: true, user }
}

export const ROLE_PENILAI = ['ASESOR', 'MITRA_BESTARI', 'KETUA_TIM_KREDENSIAL']

/** Peran yang dapat ditetapkan operator sebagai asesor penilai (maks. tepat 3 per pengajuan). */
export const ROLE_ASESOR_PENILAI = ['ASESOR', 'MITRA_BESTARI']
