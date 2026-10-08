import Link from 'next/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { StatusBadge } from '@/components/kredens/status-badge'
import { JENIS_PENGAJUAN_LABELS } from '@/lib/constants'
import { formatTanggal } from '@/lib/format'
import { ArrowRight, FileCheck2 } from 'lucide-react'

export type BarisDaftar = {
  id: string
  kode: string
  jenis: string
  status: string
  fasyankes: string | null
  submittedAt: Date | null
  updatedAt: Date
  user: { nama: string; nip?: string | null }
  /** Opsional: dokumen pindaian terunggah (mis. SPK) untuk kolom badge pimpinan. */
  dokumen?: { id: string; jenis: string }[]
}

/** Tabel daftar pengajuan untuk halaman modul staf. */
export function DaftarStaf({
  judul,
  deskripsi,
  daftar,
  detailBase,
  kosong,
  hintStatus,
  tampilkanDokumen,
  tampilkanDokumenSemua,
}: {
  judul: string
  deskripsi?: string
  daftar: BarisDaftar[]
  detailBase: string
  kosong: string
  hintStatus?: string
  /** Tampilkan kolom status dokumen pindaian (dipakai halaman pimpinan fasyankes). */
  tampilkanDokumen?: boolean
  /**
   * Tampilkan kolom "Dokumen" dengan badge SPK & RKK terpisah
   * (dipakai halaman Semua Pengajuan superadmin).
   */
  tampilkanDokumenSemua?: boolean
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{judul}</CardTitle>
        {deskripsi && <CardDescription>{deskripsi}</CardDescription>}
        {hintStatus && (
          <CardDescription className="text-amber-700">
            Menampilkan pengajuan berstatus: {hintStatus}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent>
        {daftar.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center">
            <p className="text-sm text-muted-foreground">{kosong}</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50 text-left">
                  <th className="p-3 font-semibold">Kode</th>
                  <th className="p-3 font-semibold">Asesi</th>
                  <th className="p-3 font-semibold">Jenis</th>
                  <th className="p-3 font-semibold">Status</th>
                  {(tampilkanDokumen || tampilkanDokumenSemua) && (
                    <th className="p-3 font-semibold">
                      {tampilkanDokumenSemua ? 'Dokumen' : 'Dokumen SPK'}
                    </th>
                  )}
                  <th className="p-3 font-semibold">Dikirim</th>
                  <th className="p-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {daftar.map((p) => (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="p-3 font-mono text-xs font-semibold">{p.kode}</td>
                    <td className="p-3">
                      <p className="font-medium">{p.user?.nama ?? '—'}</p>
                      <p className="text-xs text-muted-foreground">{p.fasyankes ?? '—'}</p>
                    </td>
                    <td className="p-3 text-xs">{JENIS_PENGAJUAN_LABELS[p.jenis] ?? p.jenis}</td>
                    <td className="p-3">
                      <StatusBadge status={p.status} />
                    </td>
                    {(tampilkanDokumen || tampilkanDokumenSemua) && (
                      <td className="p-3">
                        {tampilkanDokumenSemua ? (
                          (() => {
                            const jenisAda = new Set((p.dokumen ?? []).map((d) => d.jenis))
                            if (jenisAda.size === 0) {
                              return (
                                <span className="text-xs text-muted-foreground">Belum diunggah</span>
                              )
                            }
                            return (
                              <div className="flex flex-wrap gap-1">
                                {(['SPK', 'RKK'] as const)
                                  .filter((j) => jenisAda.has(j))
                                  .map((j) => (
                                    <Badge
                                      key={j}
                                      variant="outline"
                                      className={
                                        j === 'SPK'
                                          ? 'gap-1 border-emerald-300 bg-emerald-50 text-emerald-700'
                                          : 'gap-1 border-sky-300 bg-sky-50 text-sky-700'
                                      }
                                    >
                                      <FileCheck2 className="h-3.5 w-3.5" /> {j}
                                    </Badge>
                                  ))}
                              </div>
                            )
                          })()
                        ) : p.dokumen && p.dokumen.length > 0 ? (
                          <Badge
                            variant="outline"
                            className="gap-1 border-emerald-300 bg-emerald-50 text-emerald-700"
                          >
                            <FileCheck2 className="h-3.5 w-3.5" /> Terunggah
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">Belum diunggah</span>
                        )}
                      </td>
                    )}
                    <td className="p-3 text-xs text-muted-foreground">
                      {p.submittedAt ? formatTanggal(p.submittedAt) : '—'}
                    </td>
                    <td className="p-3 text-right">
                      <Link
                        href={`${detailBase}/${p.id}`}
                        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                      >
                        Proses <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
