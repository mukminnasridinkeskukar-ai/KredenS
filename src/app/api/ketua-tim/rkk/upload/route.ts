import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireApiRole } from '@/lib/role-guard'
import { prosesUnggahan } from '@/lib/dokumen'

/**
 * POST /api/ketua-tim/rkk/upload — ketua tim kredensial mengunggah pindaian
 * dokumen Rincian Kewenangan Klinis (PDF/JPG/PNG/WebP, maks 5 MB) hasil
 * penetapan tim. Dokumen dapat diunduh asesi dari menu SPK dan RKK.
 *
 * Protokol: binary langsung — ?pengajuanId=... ; body = isi file;
 * Content-Type = tipe file; header X-File-Name = nama asli file (opsional).
 */
const STATUS_BOLEH = ['REKOMENDASI_TIM', 'KETETAPAN_KADIS', 'SURAT_PENUGASAN', 'SELESAI']

export async function POST(req: NextRequest) {
  const guard = await requireApiRole(['KETUA_TIM_KREDENSIAL'])
  if (!guard.ok) return guard.response

  const pengajuanId = req.nextUrl.searchParams.get('pengajuanId')?.trim() ?? ''

  const pengajuan = await db.pengajuan.findUnique({
    where: { id: pengajuanId },
    select: { id: true, kode: true, status: true },
  })
  if (!pengajuan) {
    return NextResponse.json({ error: 'Pengajuan tidak ditemukan.' }, { status: 404 })
  }

  if (!STATUS_BOLEH.includes(pengajuan.status)) {
    return NextResponse.json(
      { error: 'Dokumen RKK dapat diunggah setelah tim kredensial menetapkan rekomendasi (tahap Rekomendasi Tim ke atas).' },
      { status: 400 }
    )
  }

  const hasil = await prosesUnggahan(req, 'RKK', guard.user.name ?? 'Ketua Tim Kredensial')
  if (!hasil.ok) {
    return NextResponse.json({ error: hasil.error }, { status: hasil.status })
  }

  await db.riwayatStatus.create({
    data: {
      pengajuanId,
      status: pengajuan.status,
      keterangan: `Dokumen Rincian Kewenangan Klinis diunggah ketua tim: ${hasil.dokumen.namaFile}`,
      oleh: guard.user.name ?? 'Ketua Tim Kredensial',
    },
  })

  return NextResponse.json({ ok: true, dokumen: hasil.dokumen }, { status: 201 })
}
