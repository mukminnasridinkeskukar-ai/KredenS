import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireApiRole } from '@/lib/role-guard'

/**
 * API khusus SUPERADMIN — kelola template kewenangan klinis per profesi.
 * GET    → daftar profesi + jumlah item
 * POST   → unggah massal { profesi, timpa, rows: [{kode, uraian, tingkatan?}] }
 * DELETE → ?profesi=Nama%20Profesi  (hapus seluruh template profesi tsb)
 */

function bersih(v: unknown): string {
  return String(v ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[●▪•]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export async function GET() {
  const guard = await requireApiRole(['SUPERADMIN'])
  if (!guard.ok) return guard.response

  const grup = await db.templateKewenangan.groupBy({
    by: ['profesi'],
    _count: { _all: true },
    orderBy: { profesi: 'asc' },
  })
  return NextResponse.json({
    profesi: grup.map((g) => ({ profesi: g.profesi, jumlah: g._count._all })),
  })
}

export async function POST(req: NextRequest) {
  const guard = await requireApiRole(['SUPERADMIN'])
  if (!guard.ok) return guard.response

  const body = await req.json().catch(() => null)
  const profesi = bersih(body?.profesi)
  const timpa = body?.timpa !== false
  const rawRows = Array.isArray(body?.rows) ? body.rows : []

  if (!profesi || profesi.length > 60) {
    return NextResponse.json({ error: 'Nama profesi wajib diisi (maks. 60 karakter)' }, { status: 400 })
  }
  if (rawRows.length === 0) {
    return NextResponse.json({ error: 'Tidak ada baris data untuk diunggah' }, { status: 400 })
  }
  if (rawRows.length > 5000) {
    return NextResponse.json({ error: 'Maksimal 5.000 baris per unggahan' }, { status: 400 })
  }

  // normalisasi + buang baris tanpa kode/uraian, deduplikasi kode (pertama menang)
  const seen = new Set<string>()
  const rows: { kode: string; uraian: string; tingkatan: string | null; urutan: number }[] = []
  for (const r of rawRows) {
    const kode = bersih(r?.kode)
    const uraian = bersih(r?.uraian)
    if (!kode || !uraian) continue
    const key = kode.toUpperCase()
    if (seen.has(key)) continue
    seen.add(key)
    rows.push({
      kode,
      uraian: uraian.slice(0, 600),
      tingkatan: bersih(r?.tingkatan) || null,
      urutan: rows.length,
    })
  }
  if (rows.length === 0) {
    return NextResponse.json(
      { error: 'Semua baris kosong/ tidak memiliki kolom Kode dan Daftar Tindakan' },
      { status: 400 },
    )
  }

  const jumlah = await db.$transaction(async (tx) => {
    if (timpa) {
      // bersihkan lalu tulis massal (payload sudah deduplikasi internal)
      await tx.templateKewenangan.deleteMany({ where: { profesi } })
      await tx.templateKewenangan.createMany({
        data: rows.map((r) => ({ ...r, profesi })),
      })
    } else {
      // gabungkan: baris lama diperbarui, baris baru ditambahkan
      for (const [i, r] of rows.entries()) {
        await tx.templateKewenangan.upsert({
          where: { profesi_kode: { profesi, kode: r.kode } },
          update: { uraian: r.uraian, tingkatan: r.tingkatan, urutan: i },
          create: { profesi, kode: r.kode, uraian: r.uraian, tingkatan: r.tingkatan, urutan: i },
        })
      }
    }
    return tx.templateKewenangan.count({ where: { profesi } })
  })

  return NextResponse.json({
    ok: true,
    message: `Template "${profesi}" tersimpan: ${rows.length} baris diunggah, total ${jumlah} item.`,
  })
}

export async function DELETE(req: NextRequest) {
  const guard = await requireApiRole(['SUPERADMIN'])
  if (!guard.ok) return guard.response

  const profesi = req.nextUrl.searchParams.get('profesi')?.trim()
  if (!profesi) {
    return NextResponse.json({ error: 'Parameter profesi wajib diisi' }, { status: 400 })
  }
  const hapus = await db.templateKewenangan.deleteMany({ where: { profesi } })
  return NextResponse.json({ ok: true, message: `Template "${profesi}" dihapus (${hapus.count} item).` })
}
