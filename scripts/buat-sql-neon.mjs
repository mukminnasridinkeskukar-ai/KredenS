// ============================================================
// KREDENS — Pembuat file SQL inisialisasi & pembaruan Neon
// ------------------------------------------------------------
// Menghasilkan file di root proyek:
//   1. init-neon.sql             → DDL penuh + data template (DB BARU)
//   2. seed-akun.sql             → INSERT 11 akun (aman diulang)
//   3. update-neon-v110.sql      → PATCH utk DB yang SUDAH BERJALAN:
//                                  kolom statusAkun + tabel
//                                  TemplateKewenangan + akun superadmin
//                                  + data template 4 profesi
// Pengguna cukup menjalankannya di SQL Editor Neon — tanpa Node.js.
// ============================================================
import { execSync } from 'node:child_process'
import { writeFileSync, readFileSync } from 'node:fs'
import { randomBytes, scryptSync } from 'node:crypto'

const PASS = 'kredens123'

function hash(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `scrypt:${salt}:${hash}`
}

function q(s) {
  if (s === null || s === undefined) return 'NULL'
  return `'${String(s).replace(/'/g, "''")}'`
}

// 1) DDL dari skema PostgreSQL Prisma
const ddl = execSync(
  'npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.postgres.prisma --script',
  { encoding: 'utf8', cwd: process.cwd() },
)

// 2) Data template kewenangan (hasil ekstraksi Excel user)
const TEMPLATE = JSON.parse(
  readFileSync('scripts/data-template-kewenangan.json', 'utf8'),
)

function sqlTemplate(prefixId) {
  const bagian = []
  for (const [profesi, items] of Object.entries(TEMPLATE)) {
    const values = items
      .map((it, i) => {
        const id = `${prefixId}_` + randomBytes(9).toString('hex')
        return `  (${q(id)}, ${q(profesi)}, ${q(it.kode)}, ${q(it.uraian)}, ${q(it.tingkatan ?? null)}, ${i})`
      })
      .join(',\n')
    bagian.push(
      `-- ${profesi} (${items.length} item)\nINSERT INTO "TemplateKewenangan" ("id", "profesi", "kode", "uraian", "tingkatan", "urutan")\nVALUES\n${values}\nON CONFLICT ("profesi", "kode") DO NOTHING;`,
    )
  }
  return bagian.join('\n\n')
}

// ---------- init-neon.sql (DB BARU) ----------
const headerInit = `-- ============================================================
-- KREDENS v1.0 — Inisialisasi database Neon (PostgreSQL)
-- Cara pakai: buka console.neon.tech -> SQL Editor -> tempel
-- SELURUH isi file ini -> Run. Jalankan SEKALI saja.
-- Jika muncul error "already exists", tabel sudah pernah dibuat —
-- untuk DB yang sudah berjalan pakai update-neon-v110.sql saja.
-- Memuat: seluruh tabel + template kewenangan klinis 4 profesi
-- (Dokter, Dokter Gigi, Perawat, Bidan).
-- ============================================================

`

writeFileSync('init-neon.sql', headerInit + ddl.trimEnd() + '\n\n-- ============================================================\n-- DATA TEMPLATE KEWENANGAN KLINIS PER PROFESI\n-- ============================================================\n\n' + sqlTemplate('tpl') + '\n')
console.log('init-neon.sql dibuat (DDL + template)')

// ---------- seed-akun.sql (11 akun) ----------
const USERS = [
  { email: 'asesi@kredens.go.id', nama: 'Ns. Ratna Kurniawati, S.Kep', role: 'ASESI', nip: '198705122010012004', jabatan: 'Perawat Ahli Pertama', instansi: 'Puskesmas Tenggarong' },
  { email: 'asesor@kredens.go.id', nama: 'drg. Siti Aminah, M.Kes', role: 'ASESOR', nip: '198003152005012003', jabatan: 'Asesor Kredensial', instansi: 'Dinas Kesehatan Kukar' },
  { email: 'asesor2@kredens.go.id', nama: 'dr. Rahmat Hidayat, Sp.OG', role: 'ASESOR', nip: '198506172009011004', jabatan: 'Asesor Kredensial', instansi: 'RSUD Tenggarong' },
  { email: 'asesor3@kredens.go.id', nama: 'Ns. Suryanto, S.Kep, M.Kes', role: 'ASESOR', nip: '198811032012011005', jabatan: 'Asesor Kredensial', instansi: 'Dinas Kesehatan Kukar' },
  { email: 'asesor4@kredens.go.id', nama: 'Apt. Dewi Lestari, M.Farm', role: 'ASESOR', nip: '199007222014022006', jabatan: 'Asesor Kredensial', instansi: 'Dinas Kesehatan Kukar' },
  { email: 'operator@kredens.go.id', nama: 'Yudho Prasetyo, S.Kom', role: 'OPERATOR_KREDENSIAL', nip: '199102232015031001', jabatan: 'Operator Kredensial', instansi: 'Dinas Kesehatan Kukar' },
  { email: 'ketuatim@kredens.go.id', nama: 'dr. H. Muhajir, Sp.PD', role: 'KETUA_TIM_KREDENSIAL', nip: '197504102003121002', jabatan: 'Ketua Tim Kredensial', instansi: 'Dinas Kesehatan Kukar' },
  { email: 'mitra@kredens.go.id', nama: 'dr. Amelia Putri', role: 'MITRA_BESTARI', nip: '199204182018012005', jabatan: 'Mitra Bestari', instansi: 'RSUD Tenggarong' },
  { email: 'pimpinan@kredens.go.id', nama: 'dr. Hasan Basri', role: 'PIMPINAN_FASYANKES', nip: '197809202006041003', jabatan: 'Kepala Puskesmas', instansi: 'Puskesmas Tenggarong' },
  { email: 'kadis@kredens.go.id', nama: 'H. Dr. Hamdani, M.Kes', role: 'KEPALA_DINAS_KESEHATAN', nip: '197002051995121001', jabatan: 'Kepala Dinas Kesehatan', instansi: 'Dinas Kesehatan Kukar' },
  { email: 'superadmin@kredens.go.id', nama: 'Superadmin KREDENS', role: 'SUPERADMIN', nip: '198812312010011001', jabatan: 'Superadmin', instansi: 'Dinas Kesehatan Kukar' },
]

const values = USERS.map((u) => {
  const id = 'usr_' + randomBytes(10).toString('hex')
  return `  (${q(id)}, ${q(u.email)}, ${q(hash(PASS))}, ${q(u.nama)}, ${q(u.role)}, ${q(u.nip)}, ${q(u.jabatan)}, ${q(u.instansi)}, true, 'AKTIF')`
})

const seed = `-- ============================================================
-- KREDENS — Isi 11 akun bawaan ke Neon (password semua akun: kredens123)
-- Termasuk akun superadmin (pengelola template kewenangan klinis).
-- Cara pakai: SQL Editor Neon -> tempel seluruh isi -> Run.
-- Aman diulang (tidak menduplikasi akun).
-- CATATAN: jalankan init-neon.sql (DB baru) atau update-neon-v110.sql
-- (DB lama) TERLEBIH DAHULU.
-- ============================================================

INSERT INTO "User" ("id", "email", "passwordHash", "nama", "role", "nip", "jabatan", "instansi", "isActive", "statusAkun")
VALUES
${values.join(',\n')}
ON CONFLICT ("email") DO NOTHING;
`

writeFileSync('seed-akun.sql', seed)
console.log('seed-akun.sql dibuat (11 akun)')

// ---------- update-neon-v110.sql (PATCH DB LAMA) ----------
const patch = `-- ============================================================
-- KREDENS v1.0 — PEMBARUAN untuk database Neon yang SUDAH BERJALAN
-- Menambahkan:
--   1. Kolom "statusAkun" pada tabel "User" (pendaftaran + verifikasi akun)
--   2. Tabel "TemplateKewenangan" (daftar acuan kewenangan klinis per profesi)
--   3. Akun superadmin@kredens.go.id (password: kredens123)
--   4. Data template kewenangan klinis: Dokter, Dokter Gigi, Perawat, Bidan
-- Cara pakai: SQL Editor Neon -> tempel SELURUH isi file ini -> Run.
-- Aman diulang (tidak menduplikasi apa pun).
-- ============================================================

-- 1) Kolom status akun (AKTIF | PENDING | DITOLAK)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "statusAkun" TEXT NOT NULL DEFAULT 'AKTIF';

-- 2) Tabel template kewenangan klinis
CREATE TABLE IF NOT EXISTS "TemplateKewenangan" (
    "id" TEXT NOT NULL,
    "profesi" TEXT NOT NULL,
    "kode" TEXT NOT NULL,
    "uraian" TEXT NOT NULL,
    "tingkatan" TEXT,
    "urutan" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TemplateKewenangan_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TemplateKewenangan_profesi_kode_key" ON "TemplateKewenangan"("profesi", "kode");
CREATE INDEX IF NOT EXISTS "TemplateKewenangan_profesi_idx" ON "TemplateKewenangan"("profesi");

-- 3) Akun superadmin
INSERT INTO "User" ("id", "email", "passwordHash", "nama", "role", "nip", "jabatan", "instansi", "isActive", "statusAkun")
VALUES (${q('usr_' + randomBytes(10).toString('hex'))}, 'superadmin@kredens.go.id', ${q(hash(PASS))}, 'Superadmin KREDENS', 'SUPERADMIN', '198812312010011001', 'Superadmin', 'Dinas Kesehatan Kukar', true, 'AKTIF')
ON CONFLICT ("email") DO NOTHING;

-- 4) Data template kewenangan klinis per profesi
${sqlTemplate('tpl')}
`

writeFileSync('update-neon-v110.sql', patch)
console.log('update-neon-v110.sql dibuat (patch DB lama)')
