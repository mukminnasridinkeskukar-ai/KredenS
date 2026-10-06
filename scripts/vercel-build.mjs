// ============================================================
// KREDENS — Build untuk Vercel (dipanggil oleh Build Command)
// ------------------------------------------------------------
// Build Command di Vercel:
//   if [ -f scripts/vercel-build.mjs ]; then node scripts/vercel-build.mjs; else npx prisma generate --schema prisma/schema.postgres.prisma && npx next build; fi
//
// Skrip ini:
//   1. Memilih skema Prisma sesuai target (Vercel/Neon → PostgreSQL, lokal → SQLite)
//   2. Menjalankan `prisma generate`
//   3. Menjalankan `next build`
// Keluar dengan kode error asli bila ada langkah yang gagal.
// ============================================================
import { execSync } from 'node:child_process'

const url = (process.env.DATABASE_URL ?? '').trim().toLowerCase()
const isVercel = process.env.VERCEL === '1' || process.env.VERCEL_ENV != null
const isPostgres = isVercel || url.startsWith('postgresql') || url.startsWith('postgres')
const schema = isPostgres ? 'prisma/schema.postgres.prisma' : 'prisma/schema.prisma'

console.log('=========================================================')
console.log('[vercel-build] Node      :', process.version)
console.log('[vercel-build] Vercel    :', isVercel ? 'ya' : 'tidak')
console.log('[vercel-build] Target DB :', isPostgres ? 'PostgreSQL (Neon/produksi)' : 'SQLite (lokal)')
console.log('[vercel-build] Skema     :', schema)
console.log('=========================================================')

function jalan(cmd, label) {
  console.log(`\n[vercel-build] > ${label}`)
  execSync(cmd, { stdio: 'inherit' })
}

// 1) Prisma Client sesuai skema target
try {
  jalan(`npx prisma generate --schema ${schema}`, 'prisma generate')
} catch (e) {
  console.error('[vercel-build] prisma generate gagal, mencoba ulang dengan --yes ...')
  jalan(`npx --yes prisma generate --schema ${schema}`, 'prisma generate (ulang)')
}

// 2) Build Next.js — Vercel menangani output standalone secara otomatis
jalan('npx next build', 'next build')

console.log('\n[vercel-build] Build selesai tanpa error ✔')
