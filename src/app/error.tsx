'use client'

import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { AlertTriangle, RefreshCw } from 'lucide-react'

/**
 * Error boundary halaman (App Router).
 * Menampilkan layar ramah berbahasa Indonesia ketika Server Component gagal
 * dirender pada production (di mana pesan asli disembunyikan Next.js dan hanya
 * tersedia "digest"). Digest ditampilkan agar pelaporan ke pengelola mudah
 * ditelusuri pada log server.
 */
export default function ErrorHalaman({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[KREDENS] Terjadi kesalahan pada halaman:', error)
  }, [error])

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100">
          <AlertTriangle className="h-7 w-7 text-amber-600" />
        </div>
        <h1 className="text-lg font-bold">Halaman Tidak Dapat Ditampilkan</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Terjadi gangguan saat memuat halaman ini. Tekan tombol di bawah untuk
          mencoba lagi. Bila terus muncul, muat ulang aplikasi atau keluar dan
          masuk kembali ke akun Anda.
        </p>
        {error?.digest && (
          <p className="mt-3 rounded-lg bg-muted px-3 py-2 font-mono text-xs text-muted-foreground">
            Kode galat: {error.digest}
          </p>
        )}
        <Button onClick={reset} className="mt-5 min-h-[40px]">
          <RefreshCw className="h-4 w-4" /> Coba Lagi
        </Button>
        <p className="mt-4 border-t pt-3 text-xs leading-relaxed text-muted-foreground">
          Petunjuk pengelola: bila galat terus muncul setelah pembaruan, buka{' '}
          <a href="/api/setup" className="font-medium text-primary underline underline-offset-2">
            /api/setup
          </a>{' '}
          — bila tertulis <span className="font-mono">ok: false</span>, buka{' '}
          <a
            href="/api/setup?force=1"
            className="font-medium text-primary underline underline-offset-2"
          >
            /api/setup?force=1
          </a>{' '}
          sekali, tunggu hingga muncul <span className="font-mono">ok: true</span>, lalu login
          kembali.
        </p>
      </div>
    </div>
  )
}
