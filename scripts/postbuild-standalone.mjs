// ============================================================
// KREDENS — Post-build untuk mode "standalone" (sandbox/pratinjau)
// ------------------------------------------------------------
// Menyalin .next/static dan public ke .next/standalone agar
// `node .next/standalone/server.js` dapat menyajikan aset.
// Catatan: langkah ini TIDAK diperlukan di Vercel — di sana
// vercel.json memakai buildCommand `next build` murni, dan
// skrip ini hanya berjalan bila dipanggil dari `npm run build`.
// Selalu exit 0 (tidak boleh menggagalkan build).
// ============================================================
import { cpSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const standalone = join(root, '.next', 'standalone')

if (!existsSync(standalone)) {
  console.log('[postbuild] .next/standalone tidak ditemukan — lewati penyalinan (wajar di Vercel).')
  process.exit(0)
}

try {
  cpSync(join(root, '.next', 'static'), join(standalone, '.next', 'static'), { recursive: true })
  if (existsSync(join(root, 'public'))) {
    cpSync(join(root, 'public'), join(standalone, 'public'), { recursive: true })
  }
  console.log('[postbuild] standalone siap: .next/static + public tersalin.')
} catch (err) {
  console.warn('[postbuild] peringatan penyalinan:', err?.message ?? err)
}

process.exit(0)
