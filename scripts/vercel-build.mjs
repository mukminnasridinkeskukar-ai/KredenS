// ============================================================
// KREDENS — Build Vercel dengan DIAGNOSIS JELAS
// ------------------------------------------------------------
// Dipakai oleh vercel.json (buildCommand). Tujuannya: bila build
// gagal di Vercel, Build Logs langsung menunjukkan TAHAP mana
// yang gagal dan FILE mana yang kurang — bukan sekadar
// "exited with 1".
//
// Tahapan:
//   TAHAP 0  PREFLIGHT — cek kelengkapan file/folder krusial
//                        (mendeteksi upload GitHub yang belum lengkap)
//   TAHAP 1  PRISMA    — prisma generate (skema PostgreSQL/Neon)
//   TAHAP 2  NEXT      — next build
// ============================================================
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const t0 = Date.now()
const garis = '='.repeat(58)
const banner = (t) => console.log(`\n${garis}\n===== [KREDENS BUILD] ${t}\n${garis}`)

// ---------- info lingkungan ----------
banner('INFO LINGKUNGAN')
console.log(`Node.js    : ${process.version}`)
console.log(`VERCEL     : ${process.env.VERCEL ?? '(tidak diset)'}`)
console.log(
  `DATABASE_URL: ${process.env.DATABASE_URL ? '(sudah diset — 10 karakter awal: ' + process.env.DATABASE_URL.slice(0, 10) + '...)' : '(BELUM diset)'}`,
)
console.log(
  `NEXTAUTH_SECRET: ${process.env.NEXTAUTH_SECRET ? '(sudah diset)' : '(BELUM diset — diisi lewat Vercel > Settings > Environment Variables)'}`,
)

// ---------- TAHAP 0: PREFLIGHT ----------
banner('TAHAP 0 — PREFLIGHT: memeriksa kelengkapan file proyek')

const FILE_WAJIB = [
  'package.json',
  'bun.lock',
  'tsconfig.json',
  'next.config.ts',
  'postcss.config.mjs',
  'tailwind.config.ts',
  'vercel.json',
  'prisma/schema.prisma',
  'prisma/schema.postgres.prisma',
  'scripts/prisma-generate.mjs',
  'scripts/vercel-build.mjs',
  'src/middleware.ts',
  'src/app/layout.tsx',
  'src/app/globals.css',
  'src/app/page.tsx',
  'src/app/login/page.tsx',
  'src/app/(app)/layout.tsx',
  'src/app/(app)/dashboard/page.tsx',
  'src/app/api/auth/[...nextauth]/route.ts',
  'src/app/api/staf/pengajuan/route.ts',
  'src/app/api/staf/asesor/route.ts',
  'src/components/kredens/app-shell.tsx',
  'src/components/kredens/staf/asesor-picker-dialog.tsx',
  'src/components/kredens/staf/status-aksi.tsx',
  'src/lib/auth.ts',
  'src/lib/db.ts',
  'src/lib/role-guard.ts',
  'public/logo.svg',
]

// Jumlah minimum file per folder (dihitung rekursif) sesuai isi paket resmi.
const FOLDER_MIN = [
  ['src/app', 55],
  ['src/components', 66],
  ['src/lib', 8],
  ['src/hooks', 2],
  ['prisma', 2],
  ['scripts', 5],
]

function hitungFile(dir) {
  let n = 0
  if (!existsSync(dir)) return -1
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    if (item.isDirectory()) n += hitungFile(join(dir, item.name))
    else n += 1
  }
  return n
}

const fileKurang = FILE_WAJIB.filter((f) => !existsSync(f))
const folderKurang = []
for (const [dir, min] of FOLDER_MIN) {
  const n = hitungFile(dir)
  if (n < min) folderKurang.push({ dir, min, n })
}

if (fileKurang.length > 0 || folderKurang.length > 0) {
  console.error('\n!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!')
  console.error('!!  PREFLIGHT GAGAL — FILE PROYEK DI GITHUB TIDAK LENGKAP !!')
  console.error('!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!\n')
  if (fileKurang.length > 0) {
    console.error(`File wajib yang TIDAK ditemukan (${fileKurang.length}):`)
    for (const f of fileKurang) console.error(`   - ${f}`)
    console.error('')
  }
  if (folderKurang.length > 0) {
    console.error('Folder yang jumlah filenya kurang dari seharusnya:')
    for (const { dir, min, n } of folderKurang) {
      console.error(`   - ${dir}: terdeteksi ${n < 0 ? 'TIDAK ADA' : n + ' file'} — seharusnya minimal ${min}`)
    }
    console.error('')
  }
  console.error('PENYEBAB: upload ke GitHub belum lengkap.')
  console.error('SOLUSI  : buka CARA-DEPLOY.md Bagian 1 — unggah ulang tahap')
  console.error('          yang berisi file/folder di atas (Add file > Upload files),')
  console.error('          lalu commit. Vercel akan otomatis men-deploy ulang.')
  process.exit(1)
}

console.log('PREFLIGHT LOLOS — seluruh file & folder krusial lengkap:')
for (const [dir, min] of FOLDER_MIN) console.log(`   ok  ${dir} (${hitungFile(dir)} file)`)

// ---------- helper eksekusi tahap ----------
function jalankan(label, cmd, args, hint) {
  banner(`TAHAP ${label}`)
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' })
  if (r.status !== 0) {
    console.error(`\n${garis}`)
    console.error(`!!!!! [KREDENS BUILD] GAGAL PADA ${label} (kode keluar ${r.status}) !!!!!`)
    console.error(`${garis}`)
    console.error(hint)
    process.exit(r.status ?? 1)
  }
  console.log(`>>> ${label} — BERHASIL`)
}

// ---------- TAHAP 1: PRISMA ----------
jalankan(
  '1 — PRISMA GENERATE (skema PostgreSQL untuk Neon)',
  'npx',
  ['prisma', 'generate', '--schema', 'prisma/schema.postgres.prisma'],
  [
    'Kemungkinan penyebab:',
    '  - File prisma/schema.postgres.prisma tidak ada/isinya salah di GitHub',
    '    (preflight sudah memeriksa, jadi jarang; periksa isi file di github.com).',
    '  - Kegagalan jaringan saat mengunduh engine Prisma -> cukup tekan Redeploy.',
  ].join('\n'),
)

// ---------- TAHAP 2: NEXT BUILD ----------
jalankan(
  '2 — NEXT BUILD',
  'npx',
  ['next', 'build'],
  [
    'Kemungkinan penyebab (lihat baris error merah di atas blok ini):',
    '  - "Module not found: ..."  -> file yang disebut belum terunggah ke GitHub.',
    '    Upload file/folder tersebut (Add file > Upload files), lalu commit.',
    '  - "Failed to fetch ... Google Fonts" -> sudah tidak dipakai lagi sejak',
    '    pembaruan font; bila masih muncul berarti layout.tsx lama masih di repo.',
    '  - Error TypeScript -> periksa file yang disebut pada pesan error.',
  ].join('\n'),
)

const detik = Math.round((Date.now() - t0) / 1000)
banner(`SELESAI — build sukses dalam ${detik} detik`)
