import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireApiRole } from '@/lib/role-guard'
import { prosesUnggahan } from '@/lib/dokumen'
import { ambilWewenangPimpinan, pimpinanBolehAkses } from '@/lib/wewenang'

/**
 * POST /api/pimpinan/spk/upload?pengajuanId=... — unggah pindaian Surat
 * Penugasan Klinis (SPK) oleh Pimpinan Fasyankes.
 *
 * Protokol: BINARY LANGSUNG (bukan multipart) — lihat src/lib/dokumen.ts.
 *   - Content-Type  : mime file (pdf/jpg/png/webp)
 *   - X-File-Name   : nama asli file (encoded, opsional)
 *   - body          : isi file
 *
 * Aturan:
 *  - Hanya PIMPINAN_FASYANKES;
 *  - Pengajuan harus berstatus KETETAPAN_KADIS / SURAT_PENUGASAN / SELESAI
 *    (konsisten dengan panel unggah pada halaman detail pimpinan);
 *  - Wewenang dicek via TempatKerja (pimpinan hanya boleh memproses asesi
 *    fasyankesnya sendiri) — fallback pencocokan nama untuk data lama;
 *  - Unggah ulang menimpa dokumen sebelumnya (satu dokumen aktif per jenis).
 */
export async function POST(req: NextRequest) {
  const guard = await requireApiRole(['PIMPINAN_FASYANKES'])
  if (!guard.ok) return guard.response

  const pengajuanId = req.nextUrl.searchParams.get('pengajuanId')?.trim() ?? ''
  if (!pengajuanId) {
    return NextResponse.json({ error: 'ID pengajuan wajib disertakan (?pengajuanId=...).' }, { status: 400 })
  }

  const p = await db.pengajuan.findUnique({
    where: { id: pengajuanId },
    select: {
      status: true,
      fasyankes: true,
      user: { select: { asesiProfile: { select: { tempatKerjaId: true } } } },
    },
  })
  if (!p) {
    return NextResponse.json({ error: 'Pengajuan tidak ditemukan.' }, { status: 404 })
  }
  if (!['KETETAPAN_KADIS', 'SURAT_PENUGASAN', 'SELESAI'].includes(p.status)) {
    return NextResponse.json(
      { error: `Unggah SPK belum diperbolehkan pada status ${p.status}. Tunggu ketetapan kewenangan klinis terbit.` },
      { status: 400 }
    )
  }

  // Pimpinan fasyankes lain tidak boleh mengunggah SPK asesi di luar fasyankesnya
  const pimpinan = await ambilWewenangPimpinan(guard.user.id)
  const cek = pimpinanBolehAkses(
    pimpinan,
    p.user.asesiProfile?.tempatKerjaId ?? null,
    p.fasyankes
  )
  if (!cek.ok) {
    return NextResponse.json({ error: cek.alasan ?? 'Bukan wewenang Anda.' }, { status: 403 })
  }

  const hasil = await prosesUnggahan(req, 'SPK', guard.user.name ?? 'Pimpinan Fasyankes')
  if (!hasil.ok) {
    return NextResponse.json({ error: hasil.error }, { status: hasil.status })
  }
  return NextResponse.json({ ok: true, dokumen: hasil.dokumen }, { status: 201 })
}
