import { NextResponse } from 'next/server'
import { ensureDbReady } from '@/lib/bootstrap'
import { db } from '@/lib/db'

/**
 * Setup satu-kali setelah deploy: buka https://<alamat-anda>/api/setup
 * Membuat tabel (bila belum ada) + data demo di database produksi (Neon),
 * lalu melaporkan status. Aman dibuka berulang kali.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET() {
  try {
    await ensureDbReady()
    const akun = await db.user.count().catch(() => -1)
    const pengajuan = await db.pengajuan.count().catch(() => -1)

    if (akun > 0) {
      return NextResponse.json({
        ok: true,
        akun,
        pengajuan,
        pesan: 'Database siap. Silakan login dengan akun demo (sandi: kredens123).',
      })
    }

    return NextResponse.json(
      {
        ok: false,
        akun,
        pesan:
          'Database belum terisi. Periksa DATABASE_URL pada Environment Variables Vercel (harus connection string Neon yang berawalan postgresql://), tunggu 1 menit, lalu buka halaman ini lagi.',
      },
      { status: 500 },
    )
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        pesan: 'Gagal menyiapkan database. Periksa DATABASE_URL di Vercel, lalu muat ulang halaman ini.',
        rincian: String((err as Error)?.message ?? err).slice(0, 300),
      },
      { status: 500 },
    )
  }
}
