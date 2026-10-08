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
 *
 * Optimasi kecepatan (sejak v1.2.2):
 * - Tabel penanda `_kredens_meta` menyimpan versi skema yang sudah terpasang.
 *   Saat server menyala, cukup 1 kueri SELECT untuk memastikan struktur DB siap
 *   (sebelumnya ±38 statement DDL dijalankan ulang di setiap cold start —
 *   membuat akses pertama setelah server sepi terasa lambat).
 * - Bila penanda tidak cocok/tidak ada, jalur penuh (DDL + seed) berjalan
 *   seperti biasa lalu penanda diperbarui.
 * - Pemeriksaan ulang paksa: GET /api/setup?force=1 (hapus penanda + jalankan
 *   jalur penuh) — berguna bila tabel terhapus tanpa sengaja.
 */
import { db } from '@/lib/db'
import { DDL_POSTGRES } from '@/lib/bootstrap-ddl'
import { seedDemo, seedKewenanganTemplate, seedSuperadmin, seedPenugasanDemo, migrasiTempatKerja } from '@/lib/seed-demo'

/**
 * Versi skema yang diharapkan aplikasi ini.
 * NAIKKAN nilainya setiap kali DDL_POSTGRES/seed wajib dijalankan ulang pada
 * deployment lama (mis. ada tabel/kolom baru):
 *   '2' = struktur v1.2 (TempatKerja, DokumenPengajuan, PenugasanAsesor)
 *   '3' = v1.2.2 — tabel penanda _kredens_meta ditambahkan
 */
const KEY_VERSI = 'schema_version'
export const VERSI_SKEMA = '3'

let selesai = false
let inFlight: Promise<void> | null = null

function isPostgres(): boolean {
  const url = (process.env.DATABASE_URL ?? '').trim().toLowerCase()
  return url.startsWith('postgresql://') || url.startsWith('postgres://')
}

const DDL_PENANDA = `CREATE TABLE IF NOT EXISTS "_kredens_meta" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "_kredens_meta_pkey" PRIMARY KEY ("key")
)`

/** Baca versi skema yang tersimpan di DB (null bila belum tercatat). */
export async function bacaVersiSkema(): Promise<string | null> {
  try {
    const rows = await db.$queryRawUnsafe<Array<{ value: string }>>(
      `SELECT "value" FROM "_kredens_meta" WHERE "key" = '${KEY_VERSI}' LIMIT 1`,
    )
    return rows?.[0]?.value ?? null
  } catch {
    // Tabel penanda belum ada — perlakukan sebagai belum tercatat.
    return null
  }
}

/** Hapus penanda versi skema (untuk pemeriksaan ulang paksa). */
export async function resetPenandaSkema(): Promise<void> {
  try {
    await db.$executeRawUnsafe(`DELETE FROM "_kredens_meta" WHERE "key" = '${KEY_VERSI}'`)
  } catch {
    // Tabel penanda belum ada — aman diabaikan.
  }
}

async function simpanVersiSkema(): Promise<void> {
  await db.$executeRawUnsafe(
    `INSERT INTO "_kredens_meta" ("key", "value") VALUES ('${KEY_VERSI}', '${VERSI_SKEMA}')
     ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updatedAt" = CURRENT_TIMESTAMP`,
  )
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

  // 1b) Tabel penanda versi skema (idempoten) — dipakai jalur cepat boot.
  await db.$executeRawUnsafe(DDL_PENANDA)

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
 *
 * Jalur cepat (sejak v1.2.2): bila penanda versi skema cocok, cukup 1 kueri
 * SELECT — seluruh DDL/seed dilewati.
 */
export function ensureDbReady(): Promise<void> {
  if (selesai) return Promise.resolve()
  if (inFlight) return inFlight

  if (!isPostgres()) {
    // Sandbox/lokal SQLite dikelola lewat `bun run db:push` — lewati.
    selesai = true
    return Promise.resolve()
  }

  inFlight = (async () => {
    const tersimpan = await bacaVersiSkema()
    if (tersimpan === VERSI_SKEMA) {
      selesai = true
      return
    }
    console.log(
      `[bootstrap] Menyiapkan struktur database (penanda skema: ${tersimpan ?? 'belum ada'} -> ${VERSI_SKEMA})...`,
    )
    await jalankan()
    await simpanVersiSkema()
    selesai = true
  })()
    .catch((err) => {
      console.error('[bootstrap] Gagal menyiapkan database:', err)
    })
    .finally(() => {
      inFlight = null
    })

  return inFlight
}

/**
 * Pemeriksaan ulang PAKSA: hapus penanda versi skema lalu jalankan jalur
 * penuh (DDL idempoten + seed yang masih kurang). Dipakai oleh
 * GET /api/setup?force=1 bila struktur database dicurigai rusak/kurang.
 */
export async function periksaUlangDb(): Promise<void> {
  selesai = false
  await resetPenandaSkema()
  return ensureDbReady()
}
