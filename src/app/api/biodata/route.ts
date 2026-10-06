import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireSession } from '@/lib/api-guard'

// GET /api/biodata — profil asesi lengkap (data pribadi + tabel-tabel)
export async function GET() {
  const guard = await requireSession()
  if (!guard.ok) return guard.response

  let profile = await db.asesiProfile.findUnique({
    where: { userId: guard.session.user.id },
    include: {
      pendidikan: { orderBy: { urutan: 'asc' } },
      pengalaman: { orderBy: { urutan: 'asc' } },
      pelatihan: { orderBy: { urutan: 'asc' } },
    },
  })

  if (!profile) {
    profile = await db.asesiProfile.create({
      data: {
        userId: guard.session.user.id,
        email: guard.session.user.email,
      },
      include: {
        pendidikan: true,
        pengalaman: true,
        pelatihan: true,
      },
    })
  }

  return NextResponse.json(profile)
}

// PUT /api/biodata — simpan data pribadi
export async function PUT(req: NextRequest) {
  const guard = await requireSession()
  if (!guard.ok) return guard.response

  const body = await req.json()
  const fields = {
    namaLengkapGelar: body.namaLengkapGelar ?? null,
    tempatLahir: body.tempatLahir ?? null,
    tanggalLahir: body.tanggalLahir ?? null,
    nip: body.nip ?? null,
    nik: body.nik ?? null,
    jenisProfesi: body.jenisProfesi ?? null,
    levelKompetensi: body.levelKompetensi ?? null,
    jenisKelamin: body.jenisKelamin ?? null,
    alamat: body.alamat ?? null,
    telepon: body.telepon ?? null,
    email: body.email ?? null,
    statusKepegawaian: body.statusKepegawaian ?? null,
    jenjangJabatan: body.jenjangJabatan ?? null,
    tempatBekerja: body.tempatBekerja ?? null,
  }

  const profile = await db.asesiProfile.upsert({
    where: { userId: guard.session.user.id },
    update: fields,
    create: { userId: guard.session.user.id, ...fields },
  })

  return NextResponse.json(profile)
}
