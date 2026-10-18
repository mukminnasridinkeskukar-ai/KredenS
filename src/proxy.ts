import { NextRequest, NextResponse } from 'next/server'
import { withAuth } from 'next-auth/middleware'

/**
 * Proxy (dulu: middleware) — konvensi Next.js 16: file ini bernama proxy.ts
 * dan fungsi eksportnya bernama proxy. Melindungi seluruh halaman aplikasi
 * (di luar /login, /daftar, /api/auth, dan aset publik) sehingga pengunjung
 * tanpa sesi dialihkan ke halaman masuk.
 */
export default withAuth({
  pages: { signIn: '/login' },
})

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/pengajuan/:path*',
    '/biodata/:path*',
    '/kredensialing/:path*',
    '/spk-rkk/:path*',
    '/jadwal-kredensial/:path*',
    '/akun-saya/:path*',
    '/template-kewenangan/:path*',
    '/kelola-akun/:path*',
    '/semua-data/:path*',
  ],
}
