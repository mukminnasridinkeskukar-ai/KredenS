/**
 * Menambah 3 akun asesor tambahan ke database yang sudah berjalan
 * (idempoten — aman dijalankan berulang).
 * Jalankan: bun scripts/tambah-asesor.ts
 */
import { PrismaClient } from '@prisma/client'
import { randomBytes, scryptSync } from 'crypto'

const db = new PrismaClient()

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `scrypt:${salt}:${hash}`
}

const PASS = 'kredens123'

const ASESOR_TAMBAHAN = [
  { email: 'asesor2@kredens.go.id', nama: 'dr. Rahmat Hidayat, Sp.OG', role: 'ASESOR', nip: '198506172009011004', jabatan: 'Asesor Kredensial', instansi: 'RSUD Tenggarong' },
  { email: 'asesor3@kredens.go.id', nama: 'Ns. Suryanto, S.Kep, M.Kes', role: 'ASESOR', nip: '198811032012011005', jabatan: 'Asesor Kredensial', instansi: 'Dinas Kesehatan Kukar' },
  { email: 'asesor4@kredens.go.id', nama: 'Apt. Dewi Lestari, M.Farm', role: 'ASESOR', nip: '199007222014022006', jabatan: 'Asesor Kredensial', instansi: 'Dinas Kesehatan Kukar' },
]

async function main() {
  for (const u of ASESOR_TAMBAHAN) {
    await db.user.upsert({
      where: { email: u.email },
      update: { nama: u.nama, role: u.role, nip: u.nip, jabatan: u.jabatan, instansi: u.instansi, isActive: true },
      create: { ...u, passwordHash: hashPassword(PASS) },
    })
    console.log('- asesor siap:', u.email)
  }
  const jumlah = await db.user.count({ where: { role: { in: ['ASESOR', 'MITRA_BESTARI'] }, isActive: true } })
  console.log(`Total kandidat asesor penilai aktif: ${jumlah}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
