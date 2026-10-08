import { NextResponse } from 'next/server'
import {
  ensureDbReady,
  periksaUlangDb,
  bacaVersiSkema,
  bacaGalatBootstrap,
  VERSI_SKEMA,
} from '@/lib/bootstrap'
import { db } from '@/lib/db'

/**
 * Setup satu-kali setelah deploy: buka https://<alamat-anda>/api/setup
 * Membuat tabel (bila belum ada) + data demo di database produksi (Neon),
 * lalu melaporkan status. Aman dibuka berulang kali.
 *
 * Varian pemulihan: https://<alamat-anda>/api/setup?force=1 — menghapus
 * penanda versi skema lalu menjalankan pemeriksaan struktur PENUH secara
 * paksa (DDL idempoten + seed yang masih kurang). Dipakai bila struktur
 * database dicurigai rusak/kurang (mis. tabel terhapus tanpa sengaja).
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: Request) {
  try {
    const force = new URL(request.url).searchParams.get('force')
    if (force) {
      console.log('[setup] Mode paksa (?force=1) — pemeriksaan struktur penuh dijalankan.')
      await periksaUlangDb()
    } else {
      await ensureDbReady()
    }
    const akun = await db.user.count().catch(() => -1)
    const pengajuan = await db.pengajuan.count().catch(() => -1)
    const tersimpan = await bacaVersiSkema().catch(() => null)
    const galat = bacaGalatBootstrap()

    if (akun > 0) {
      return NextResponse.json({
        ok: true,
        akun,
        pengajuan,
        versiSkema: tersimpan ?? 'belum tercatat',
        versiDiharapkan: VERSI_SKEMA,
        ...(galat ? { catatan: `Sebagian pengisian data (seed) gagal: ${galat}` } : {}),
        pesan: force
          ? 'Database diperiksa ulang secara paksa (force). Struktur disesuaikan kembali. Silakan login dengan akun demo (sandi: kredens123).'
          : 'Database siap. Silakan login dengan akun demo (sandi: kredens123).',
      })
    }

    return NextResponse.json(
      {
        ok: false,
        akun,
        versiSkema: tersimpan ?? 'belum tercatat',
        ...(galat ? { galatBootstrap: galat } : {}),
        pesan:
          'Database belum terisi. Periksa DATABASE_URL pada Environment Variables Vercel (harus connection string Neon yang berawalan postgresql://), tunggu 1 menit, lalu buka halaman ini lagi. Bila tetap gagal, buka /api/setup?force=1 dan/atau periksa Runtime Logs Vercel (cari baris [bootstrap]).',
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
