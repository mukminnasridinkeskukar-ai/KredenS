import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireSession } from '@/lib/api-guard'
import { requireApiRole, ROLE_ASESOR_PENILAI } from '@/lib/role-guard'

const JUMLAH_ASESOR_WAJIB = 3

// GET /api/staf/pengajuan — daftar seluruh pengajuan (semua asesi) untuk staf
export async function GET() {
  const guard = await requireSession()
  if (!guard.ok) return guard.response
  if (guard.session.user.role === 'ASESI') {
    return NextResponse.json({ error: 'Hanya untuk staf' }, { status: 403 })
  }

  const list = await db.pengajuan.findMany({
    orderBy: { updatedAt: 'desc' },
    include: {
      user: { select: { nama: true, nip: true, jabatan: true } },
      kewenangan: true,
      rekomendasiTim: true,
      rekomendasiKadis: true,
      spk: true,
    },
  })
  return NextResponse.json(list)
}

const TRANSISI: Record<
  string,
  { status: string; keterangan: string; roles: string[]; dari: string[] }
> = {
  MULAI_VERIFIKASI: {
    status: 'VERIFIKASI',
    keterangan: 'Operator mulai memverifikasi berkas',
    roles: ['OPERATOR_KREDENSIAL'],
    dari: ['DIAJUKAN'],
  },
  VERIFIKASI_LANJUT: {
    status: 'PENILAIAN_TIM',
    keterangan: 'Berkas diverifikasi operator, dinyatakan lengkap — diteruskan ke penilaian tim',
    roles: ['OPERATOR_KREDENSIAL'],
    dari: ['DIAJUKAN', 'VERIFIKASI'],
  },
  KEMBALIKAN_DRAF: {
    status: 'DRAFT',
    keterangan: 'Berkas dikembalikan ke asesi untuk dilengkapi',
    roles: ['OPERATOR_KREDENSIAL'],
    dari: ['DIAJUKAN', 'VERIFIKASI'],
  },
  TETAPKAN_ASESOR: {
    status: 'PENILAIAN_TIM',
    keterangan: 'Penetapan/penyesuaian tiga asesor penilai',
    roles: ['OPERATOR_KREDENSIAL'],
    dari: ['PENILAIAN_TIM'],
  },
  TANDAI_SELESAI: {
    status: 'SELESAI',
    keterangan: 'Proses kredensial dinyatakan selesai',
    roles: ['OPERATOR_KREDENSIAL', 'PIMPINAN_FASYANKES'],
    dari: ['SURAT_PENUGASAN'],
  },
}

// POST /api/staf/pengajuan — aksi transisi status
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  const aksi: string | undefined = body?.aksi
  const pengajuanId: string | undefined = body?.pengajuanId

  if (!aksi || !TRANSISI[aksi]) {
    return NextResponse.json({ error: 'Aksi tidak dikenal' }, { status: 400 })
  }
  const t = TRANSISI[aksi]
  const guard = await requireApiRole(t.roles)
  if (!guard.ok) return guard.response
  if (!pengajuanId) {
    return NextResponse.json({ error: 'pengajuanId wajib diisi' }, { status: 400 })
  }

  const pengajuan = await db.pengajuan.findUnique({
    where: { id: pengajuanId },
    include: { user: { select: { nama: true } } },
  })
  if (!pengajuan) {
    return NextResponse.json({ error: 'Pengajuan tidak ditemukan' }, { status: 404 })
  }
  if (pengajuan.status === 'DRAFT') {
    return NextResponse.json(
      { error: 'Pengajuan masih draf — menunggu dikirim oleh asesi' },
      { status: 400 }
    )
  }
  if (!t.dari.includes(pengajuan.status)) {
    return NextResponse.json(
      { error: `Aksi ini hanya berlaku untuk pengajuan berstatus ${t.dari.join(' / ')}` },
      { status: 400 }
    )
  }

  // VERIFIKASI_LANJUT & TETAPKAN_ASESOR wajib menetapkan tepat 3 asesor penilai.
  const butuhAsesor = aksi === 'VERIFIKASI_LANJUT' || aksi === 'TETAPKAN_ASESOR'
  let asesorBaru: { id: string; nama: string }[] = []
  if (butuhAsesor) {
    const ids: unknown = body?.asesorIds
    if (
      !Array.isArray(ids) ||
      ids.length !== JUMLAH_ASESOR_WAJIB ||
      new Set(ids as string[]).size !== JUMLAH_ASESOR_WAJIB ||
      (ids as unknown[]).some((v) => typeof v !== 'string' || !v.trim())
    ) {
      return NextResponse.json(
        {
          error: `Tetapkan tepat ${JUMLAH_ASESOR_WAJIB} asesor penilai (pilih ${JUMLAH_ASESOR_WAJIB} orang yang berbeda)`,
        },
        { status: 400 }
      )
    }
    const unik = [...new Set(ids as string[])]
    const found = await db.user.findMany({ where: { id: { in: unik } } })
    const hilang = unik.filter((id) => !found.some((u) => u.id === id))
    if (hilang.length > 0) {
      return NextResponse.json(
        { error: 'Ada asesor yang tidak ditemukan — muat ulang daftar lalu coba lagi' },
        { status: 400 }
      )
    }
    const tidakValid = found.filter(
      (u) => !ROLE_ASESOR_PENILAI.includes(u.role) || !u.isActive
    )
    if (tidakValid.length > 0) {
      return NextResponse.json(
        {
          error: `Bukan asesor aktif: ${tidakValid.map((u) => u.nama).join(', ')}`,
        },
        { status: 400 }
      )
    }
    asesorBaru = found.map((u) => ({ id: u.id, nama: u.nama }))
  }

  const namaAsesor = asesorBaru.map((a) => a.nama).join('; ')
  const keterangan = butuhAsesor
    ? aksi === 'VERIFIKASI_LANJUT'
      ? `Berkas diverifikasi operator, dinyatakan lengkap — ditetapkan tiga asesor penilai: ${namaAsesor}`
      : `Penetapan/penyesuaian tiga asesor penilai: ${namaAsesor}`
    : t.keterangan

  const updated = await db.$transaction(async (tx) => {
    if (butuhAsesor) {
      await tx.asesorDitetapkan.deleteMany({ where: { pengajuanId } })
      await tx.asesorDitetapkan.createMany({
        data: asesorBaru.map((a) => ({
          pengajuanId,
          asesorId: a.id,
          ditetapkanOleh: guard.user.name,
        })),
      })
    }
    return tx.pengajuan.update({
      where: { id: pengajuanId },
      data: {
        status: t.status,
        riwayat: {
          create: {
            status: t.status,
            keterangan,
            oleh: guard.user.name,
          },
        },
      },
      include: { user: { select: { nama: true } } },
    })
  })

  return NextResponse.json(updated)
}
