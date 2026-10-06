import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireApiRole } from '@/lib/role-guard'

/** POST /api/pimpinan/logbook — pimpinan fasyankes memverifikasi laporan
 * logbook bulanan asesi: setujui (DIVERIFIKASI) atau minta perbaikan (REVISI).
 * Body: { logbookId, aksi: 'DIVERIFIKASI' | 'REVISI', catatan? }
 *
 * Pimpinan hanya berhak memverifikasi laporan asesi yang fasyankesnya
 * sama dengan instansi pimpinan (nama fasyankes pada pengajuan). */
export async function POST(req: NextRequest) {
  const guard = await requireApiRole(['PIMPINAN_FASYANKES'])
  if (!guard.ok) return guard.response

  const body = await req.json().catch(() => null)
  const logbookId: string | undefined = body?.logbookId
  const aksi: string | undefined = body?.aksi
  const catatan: string | undefined = body?.catatan

  if (!logbookId || !['DIVERIFIKASI', 'REVISI'].includes(aksi ?? '')) {
    return NextResponse.json(
      { error: 'logbookId dan aksi (DIVERIFIKASI/REVISI) wajib diisi' },
      { status: 400 }
    )
  }
  if (aksi === 'REVISI' && !catatan?.trim()) {
    return NextResponse.json(
      { error: 'Catatan wajib diisi saat meminta perbaikan laporan' },
      { status: 400 }
    )
  }

  const logbook = await db.logbookBulanan.findFirst({
    where: { id: logbookId },
    include: {
      pengajuan: {
        select: { kode: true, fasyankes: true, user: { select: { nama: true } } },
      },
      entri: true,
    },
  })
  if (!logbook) {
    return NextResponse.json({ error: 'Laporan logbook tidak ditemukan' }, { status: 404 })
  }

  // Kewenangan pimpinan: instansi pimpinan harus cocok dengan fasyankes asesi
  const pimpinan = await db.user.findUnique({
    where: { id: guard.user.id },
    select: { instansi: true },
  })
  const instansiPimpinan = pimpinan?.instansi?.trim()
  const fasyankesAsesi = logbook.pengajuan.fasyankes?.trim()
  if (instansiPimpinan && fasyankesAsesi && instansiPimpinan !== fasyankesAsesi) {
    return NextResponse.json(
      {
        error: `Laporan ini milik fasyankes "${fasyankesAsesi}" — bukan wewenang Anda (${instansiPimpinan})`,
      },
      { status: 403 }
    )
  }

  if (logbook.status !== 'DIAJUKAN') {
    return NextResponse.json(
      { error: 'Hanya laporan berstatus Menunggu Verifikasi yang dapat diproses' },
      { status: 400 }
    )
  }
  if (logbook.entri.length === 0) {
    return NextResponse.json(
      { error: 'Laporan tidak memiliki isian apa pun' },
      { status: 400 }
    )
  }

  const updated = await db.logbookBulanan.update({
    where: { id: logbook.id },
    data:
      aksi === 'DIVERIFIKASI'
        ? {
            status: 'DIVERIFIKASI',
            diverifikasiOleh: guard.user.name,
            diverifikasiPada: new Date(),
            catatanPimpinan: catatan?.trim() || null,
          }
        : {
            status: 'REVISI',
            catatanPimpinan: catatan!.trim(),
            diverifikasiOleh: null,
            diverifikasiPada: null,
          },
  })

  return NextResponse.json({ ok: true, logbook: updated })
}
