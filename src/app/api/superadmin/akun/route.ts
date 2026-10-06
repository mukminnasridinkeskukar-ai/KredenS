import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { db } from '@/lib/db'
import { requireApiRole } from '@/lib/role-guard'
import { hashPassword } from '@/lib/password'
import { ROLES, ROLE_LABELS } from '@/lib/constants'

/**
 * Manajemen penuh akun untuk SUPERADMIN (akses penuh semua akun).
 *
 * GET    /api/superadmin/akun  — daftar seluruh akun + jumlah pengajuan
 * PATCH  { id, aksi, ... }     — aksi: aktifkan | nonaktifkan | peran | data
 * POST   { id, sandiBaru? }    — reset kata sandi (hasil dikirim sekali)
 * DELETE ?id=                  — hapus akun permanen (ikut menghapus
 *                                pengajuan & biodata milik akun tersebut)
 *
 * Perlindungan diri: superadmin tidak dapat menonaktifkan, mengganti peran,
 * mereset sandi, atau menghapus akunnya sendiri — mencegah terkunci dari
 * sistem. Akun superadmin lain tetap dapat dikelola.
 */

const ALFABET_SANDI = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'

function buatSandiAcak(panjang = 10): string {
  const bytes = randomBytes(panjang)
  let sandi = ''
  for (let i = 0; i < panjang; i++) sandi += ALFABET_SANDI[bytes[i] % ALFABET_SANDI.length]
  return sandi
}

function labelPeran(role: string): string {
  return ROLE_LABELS[role] ?? role
}

export async function GET() {
  const guard = await requireApiRole(['SUPERADMIN'])
  if (!guard.ok) return guard.response

  const daftar = await db.user.findMany({
    orderBy: [{ isActive: 'asc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      nama: true,
      email: true,
      role: true,
      nip: true,
      jabatan: true,
      instansi: true,
      telepon: true,
      isActive: true,
      createdAt: true,
      tempatKerjaId: true,
      tempatKerja: { select: { nama: true } },
      _count: { select: { pengajuan: true } },
    },
  })

  const statistik = {
    total: daftar.length,
    menungguVerifikasi: daftar.filter((u) => !u.isActive).length,
    superadmin: daftar.filter((u) => u.role === 'SUPERADMIN').length,
    perPeran: daftar.reduce<Record<string, number>>((acc, u) => {
      acc[u.role] = (acc[u.role] ?? 0) + 1
      return acc
    }, {}),
  }

  return NextResponse.json({ daftar, statistik })
}

export async function PATCH(req: NextRequest) {
  const guard = await requireApiRole(['SUPERADMIN'])
  if (!guard.ok) return guard.response

  const body = await req.json().catch(() => null)
  const id = String(body?.id ?? '')
  const aksi = String(body?.aksi ?? '')
  if (!id || !aksi) {
    return NextResponse.json({ error: 'ID akun dan aksi wajib disertakan.' }, { status: 400 })
  }

  const target = await db.user.findUnique({
    where: { id },
    include: { _count: { select: { pengajuan: true } } },
  })
  if (!target) return NextResponse.json({ error: 'Akun tidak ditemukan.' }, { status: 404 })

  const sendiri = id === guard.user.id

  if (aksi === 'aktifkan') {
    if (target.isActive) {
      return NextResponse.json({ error: 'Akun ini sudah aktif.' }, { status: 400 })
    }
    await db.user.update({ where: { id }, data: { isActive: true } })
    return NextResponse.json({
      ok: true,
      pesan: `Akun ${target.nama} diaktifkan dan dapat langsung masuk ke aplikasi.`,
    })
  }

  if (aksi === 'nonaktifkan') {
    if (sendiri) {
      return NextResponse.json(
        { error: 'Anda tidak dapat menonaktifkan akun sendiri.' },
        { status: 400 }
      )
    }
    if (!target.isActive) {
      return NextResponse.json({ error: 'Akun ini sudah nonaktif.' }, { status: 400 })
    }
    await db.user.update({ where: { id }, data: { isActive: false } })
    return NextResponse.json({
      ok: true,
      pesan: `Akun ${target.nama} dinonaktifkan. Sesi aktifnya otomatis dicabut dan tidak dapat masuk sampai diaktifkan kembali.`,
    })
  }

  if (aksi === 'peran') {
    if (sendiri) {
      return NextResponse.json(
        { error: 'Peran akun sendiri tidak dapat diubah dari sini — gunakan akun superadmin lain bila diperlukan.' },
        { status: 400 }
      )
    }
    const peran = String(body?.role ?? '')
    if (!(ROLES as readonly string[]).includes(peran)) {
      return NextResponse.json({ error: 'Peran tidak dikenal.' }, { status: 400 })
    }
    if (peran === target.role) {
      return NextResponse.json({ error: 'Akun ini sudah memiliki peran tersebut.' }, { status: 400 })
    }
    await db.user.update({ where: { id }, data: { role: peran } })
    return NextResponse.json({
      ok: true,
      pesan: `Peran ${target.nama} diubah dari ${labelPeran(target.role)} menjadi ${labelPeran(peran)}.`,
    })
  }

  if (aksi === 'data') {
    const data: Record<string, string | null> = {}
    const teks: Array<[string, string, number]> = [
      ['nama', 'Nama', 100],
      ['nip', 'NIP', 40],
      ['jabatan', 'Jabatan', 120],
      ['instansi', 'Instansi', 150],
      ['telepon', 'Telepon', 30],
    ]
    for (const [kolom, label, maks] of teks) {
      if (kolom in body) {
        const nilai = typeof body[kolom] === 'string' ? (body[kolom] as string).trim() : ''
        if (nilai.length > maks) {
          return NextResponse.json({ error: `${label} maksimal ${maks} karakter.` }, { status: 400 })
        }
        data[kolom] = nilai || null
      }
    }
    if ('nama' in body && !data.nama) {
      return NextResponse.json({ error: 'Nama tidak boleh kosong.' }, { status: 400 })
    }

    // Tempat kerja (fasyankes) — khusus relevan untuk akun Pimpinan Fasyankes:
    // menghubungkan akun ke master TempatKerja agar wewenangnya tepat.
    if ('tempatKerjaId' in body) {
      const tkId = String(body.tempatKerjaId ?? '').trim()
      if (tkId) {
        const tk = await db.tempatKerja.findUnique({ where: { id: tkId } })
        if (!tk) {
          return NextResponse.json({ error: 'Tempat kerja tidak ditemukan.' }, { status: 400 })
        }
        data.tempatKerjaId = tk.id
        // Snapshot nama fasyankes pada instansi akun agar tampilan konsisten
        data.instansi = tk.nama
      } else {
        data.tempatKerjaId = null
      }
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'Tidak ada data yang diubah.' }, { status: 400 })
    }
    await db.user.update({ where: { id }, data })
    return NextResponse.json({ ok: true, pesan: `Data akun ${target.nama} diperbarui.` })
  }

  return NextResponse.json({ error: 'Aksi tidak dikenal.' }, { status: 400 })
}

export async function POST(req: NextRequest) {
  const guard = await requireApiRole(['SUPERADMIN'])
  if (!guard.ok) return guard.response

  const body = await req.json().catch(() => null)
  const id = String(body?.id ?? '')
  if (!id) return NextResponse.json({ error: 'ID akun wajib disertakan.' }, { status: 400 })
  if (id === guard.user.id) {
    return NextResponse.json(
      { error: 'Untuk mengganti sandi sendiri, gunakan menu Akun Saya → Keamanan.' },
      { status: 400 }
    )
  }

  const target = await db.user.findUnique({ where: { id } })
  if (!target) return NextResponse.json({ error: 'Akun tidak ditemukan.' }, { status: 404 })

  const sandiBaru =
    typeof body?.sandiBaru === 'string' && body.sandiBaru.trim()
      ? body.sandiBaru.trim()
      : buatSandiAcak()
  if (sandiBaru.length < 8) {
    return NextResponse.json({ error: 'Kata sandi baru minimal 8 karakter.' }, { status: 400 })
  }

  await db.user.update({ where: { id }, data: { passwordHash: hashPassword(sandiBaru) } })
  return NextResponse.json({
    ok: true,
    pesan: `Kata sandi ${target.nama} (${target.email}) telah direset. Catat sandi baru sekarang — hanya ditampilkan sekali.`,
    sandiBaru,
  })
}

export async function DELETE(req: NextRequest) {
  const guard = await requireApiRole(['SUPERADMIN'])
  if (!guard.ok) return guard.response

  const id = req.nextUrl.searchParams.get('id') ?? ''
  if (!id) return NextResponse.json({ error: 'ID akun wajib disertakan.' }, { status: 400 })
  if (id === guard.user.id) {
    return NextResponse.json({ error: 'Anda tidak dapat menghapus akun sendiri.' }, { status: 400 })
  }

  const target = await db.user.findUnique({
    where: { id },
    include: { _count: { select: { pengajuan: true } } },
  })
  if (!target) return NextResponse.json({ error: 'Akun tidak ditemukan.' }, { status: 404 })

  const jumlahPengajuan = target._count.pengajuan
  await db.user.delete({ where: { id } })

  return NextResponse.json({
    ok: true,
    pesan:
      jumlahPengajuan > 0
        ? `Akun ${target.nama} dihapus permanen beserta ${jumlahPengajuan} pengajuannya (termasuk seluruh riwayat biodata, penilaian, dan dokumen).`
        : `Akun ${target.nama} (${target.email}) dihapus permanen.`,
  })
}
