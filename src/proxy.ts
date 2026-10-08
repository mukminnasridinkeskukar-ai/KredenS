/**
 * Proxy Next.js 16 (konvensi baru yang menggantikan "middleware" —
 * peringatan deprecated pada build log hilang sejak file ini diberi nama
 * proxy.ts pada v1.2.2).
 *
 * Guard sesi: semua halaman dalam matcher wajib login; pengunjung tanpa
 * sesi dialihkan ke /login dengan callbackUrl agar kembali ke halaman tujuan.
 */
import { withAuth } from 'next-auth/middleware'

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
