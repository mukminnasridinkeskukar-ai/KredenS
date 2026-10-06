import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireApiRole } from '@/lib/role-guard'
import { prosesUnggahan } from '@/lib/dokumen'
import { ambilWewenangPimpinan, pimpinanBolehAkses } from '@/lib/wewenang'

/**
 * POST /api/pimpinan/spk/upload — pimpinan fasyankes mengunggah pindaian
 * Surat Penugasan Klinis (PDF/JPG/PNG/WebP, maks 5 MB) untuk pengajuan
 * fasyankesnya. Dokumen dapat diunduh asesi dari menu SPK dan RKK.
 *
 * Protokol: binary langsung — ?pengajuanId=... ; body = isi file;
 * Content-Type = tipe file; header X-File-Name = nama asli file (opsional).
 *
 * Wewenang: pimpinan hanya boleh mengunggah untuk asesi yang tempat
 * kerjanya sama dengan tempat kerja pimpinan (fallback: instansi == nama
 * fasyankes pada pengajuan untuk data lama).
 */
const STATUS_BOLEH = ['KETETAPAN_KADIS', 'SURAT_PENUGASAN', 'SELESAI']

export async function POST(req: NextRequest) {
  const guard = await requireApiRole(['PIMPINAN_FASYANKES'])
  if (!guard.ok) return guard.response

  const pengajuanId = req.nextUrl.searchParams.get('pengajuanId')?.trim() ?? ''

  const pengajuan = await db.pengajuan.findUnique({
    where: { id: pengajuanId },
    select: {
      id: true,
      kode: true,
      status: true,
      fasyankes: true,
      user: { select: { asesiProfile: { select: { tempatKerjaId: true } } } },
    },
  })
  if (!pengajuan) {
    return NextResponse.json({ error: 'Pengajuan tidak ditemukan.' }, { status: 404 })
  }

  // Kewenangan fasyankes
  const pimpinan = await ambilWewenangPimpinan(guard.user.id)
  const cek = pimpinanBolehAkses(
    pimpinan,
    pengajuan.user.asesiProfile?.tempatKerjaId ?? null,
    pengajuan.fasyankes
  )
  if (!cek.ok) {
    return NextResponse.json({ error: cek.alasan ?? 'Bukan wewenang Anda.' }, { status: 403 })
  }

  if (!STATUS_BOLEH.includes(pengajuan.status)) {
    return NextResponse.json(
      { error: 'Dokumen SPK hanya dapat diunggah setelah ketetapan kewenangan klinis terbit (tahap Ketetapan Kadis ke atas).' },
      { status: 400 }
    )
  }

  const hasil = await prosesUnggahan(req, 'SPK', guard.user.name ?? 'Pimpinan Fasyankes')
  if (!hasil.ok) {
    return NextResponse.json({ error: hasil.error }, { status: hasil.status })
  }

  await db.riwayatStatus.create({
    data: {
      pengajuanId,
      status: pengajuan.status,
      keterangan: `Dokumen Surat Penugasan Klinis diunggah pimpinan fasyankes: ${hasil.dokumen.namaFile}`,
      oleh: guard.user.name ?? 'Pimpinan Fasyankes',
    },
  })

  return NextResponse.json({ ok: true, dokumen: hasil.dokumen }, { status: 201 })
}
