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
