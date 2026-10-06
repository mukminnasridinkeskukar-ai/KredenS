/**
 * Auto-setup database untuk produksi (Neon/Vercel).
 *
 * Masalah yang diselesaikan: pengguna pemula yang deploy via GitHub + Vercel
 * tidak memiliki Node.js di komputer untuk menjalankan `prisma db push` dan
 * `seed`. Dengan modul ini, tabel dan data demo dibuat OTOMATIS saat:
 * - percobaan login pertama (dipanggil dari authorize di src/lib/auth.ts), atau
 * - membuka GET /api/setup sekali setelah deploy.
 *
 * Aman dijalankan berulang:
 * - DDL memakai CREATE SCHEMA IF NOT EXISTS + abaikan error "already exists".
 * - Seed hanya berjalan bila tabel User masih kosong (upsert per akun).
 * - Hanya aktif bila DATABASE_URL ber-Postgres; di sandbox SQLite dilewati.
 */
import { db } from '@/lib/db'
import { DDL_POSTGRES } from '@/lib/bootstrap-ddl'
import { seedDemo, seedKewenanganTemplate, seedSuperadmin, seedPenugasanDemo, migrasiTempatKerja } from '@/lib/seed-demo'

let selesai = false
let inFlight: Promise<void> | null = null

function isPostgres(): boolean {
  const url = (process.env.DATABASE_URL ?? '').trim().toLowerCase()
  return url.startsWith('postgresql://') || url.startsWith('postgres://')
}

async function jalankan(): Promise<void> {
  // 1) Pastikan semua tabel ada. DDL bersifat idempoten (struktur yang sudah
  //    ada diabaikan), sehingga aman dijalankan juga pada deployment lama —
  //    tabel baru (mis. KewenanganTemplate) otomatis ikut terpasang.
  for (const stmt of DDL_POSTGRES) {
    try {
      await db.$executeRawUnsafe(stmt)
    } catch (err) {
      const pesan = String((err as Error)?.message ?? err)
      // Tabel/indeks/constraint yang sudah ada diabaikan (idempoten)
      if (!/already exists|duplicate/i.test(pesan)) throw err
    }
  }

  // 2) Isi data demo bila database masih kosong
  const jumlah = await db.user.count()
  if (jumlah === 0) {
    console.log('[bootstrap] Database kosong — mengisi akun & data demo...')
    const hasil = await seedDemo()
    console.log(`[bootstrap] Selesai: ${hasil.akun} akun, pengajuan demo: ${hasil.pengajuanBaru.join(', ') || '(sudah ada)'}`)
  } else {
    // Deployment lama: pastikan tabel template kewenangan terisi
    // (idempoten — hanya mengisi bila masih kosong) dan akun superadmin
    // tersedia (deployment lama tidak pernah menjalankan seedDemo penuh).
    await seedKewenanganTemplate()
    const sa = await seedSuperadmin()
    if (sa.dibuat) console.log('[bootstrap] Akun superadmin dibuat untuk deployment lama.')
    // Deployment lama: pengajuan demo yang sudah melewati verifikasi diberi
    // penugasan asesor agar tetap dinilai sesuai aturan baru.
    const tg = await seedPenugasanDemo()
    if (tg.dibuat) console.log('[bootstrap] Penugasan asesor demo dibuat untuk deployment lama.')
    // Deployment lama: master data TempatKerja dibuat dari nilai teks yang
    // sudah ada (biodata asesi & akun pimpinan) lalu dihubungkan via ID.
    const tk = await migrasiTempatKerja()
    if (tk.terhubung > 0) console.log(`[bootstrap] Tempat kerja: ${tk.dibuat} dibuat, ${tk.terhubung} terhubung.`)
  }
}

/**
 * Dipanggil sebelum pencocokan akun pada login, atau dari /api/setup.
 * Idempoten dan ber-concurrency aman: hanya satu eksekusi per instance.
 */
export function ensureDbReady(): Promise<void> {
  if (selesai) return Promise.resolve()
  if (inFlight) return inFlight

  if (!isPostgres()) {
    // Sandbox/lokal SQLite dikelola lewat `bun run db:push` — lewati.
    selesai = true
    return Promise.resolve()
  }

  inFlight = jalankan()
    .then(() => {
      selesai = true
    })
    .catch((err) => {
      console.error('[bootstrap] Gagal menyiapkan database:', err)
    })
    .finally(() => {
      inFlight = null
    })

  return inFlight
}
