import { NextRequest, NextResponse } from 'next/server'
import { SITUS_UTAMA } from '@/lib/constants'

/**
 * Proxy (dulu: middleware) — konvensi Next.js 16: file ini bernama proxy.ts.
 *
 * v1.3.6 — Pengamanan sesi: pengunjung TANPA cookie sesi (belum login, sesi
 * hangus, tab baru tanpa sesi) yang membuka halaman aplikasi mana pun
 * dialihkan ke SITUS UTAMA (mukminnasri.com), bukan ke halaman masuk.
 * Halaman /login tetap dapat diakses langsung bagi yang mengetahui
 * tautannya (mis. tautan dari situs utama).
 *
 * Desain: proxy hanya pemeriksaan kasar keberadaan cookie (tanpa ketergantungan
 * env/secret sehingga identik di dev & produksi); VERIFIKASI ASLI dilakukan di
 * guard server tiap halaman (getServerSession/requirePageRole) dan tiap API
 * (requireApiRole) — cookie palsu tetap gagal di sana (401/redirect), tidak ada
 * data yang bocor. Sesi JWT berumur maksimal 8 jam (auth.ts), sehingga cookie
 * lama otomatis hangus oleh peramban.
 */
export default async function proxy(req: NextRequest) {
  const adaSesi =
    !!req.cookies.get('next-auth.session-token') ||
    !!req.cookies.get('__Secure-next-auth.session-token')
  if (!adaSesi) {
    return NextResponse.redirect(new URL(SITUS_UTAMA), 307)
  }
  return NextResponse.next()
}

export const config = {
  matcher: [
    // Semua halaman KECUALI: halaman masuk/daftar, API (dengan guard sendiri),
    // aset statis Next, dan aset publik aplikasi.
    '/((?!login|daftar|api|_next/static|_next/image|_next/webpack-hmr|favicon.ico|icon.png|robots.txt|logo-mark.png|logo-full.png|manifest.webmanifest|sitemap.xml).*)',
  ],
}
