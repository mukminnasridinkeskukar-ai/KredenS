import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ROLE_LABELS } from '@/lib/constants'
import { BadgeCheck, UserRoundX } from 'lucide-react'

type Ditetapkan = {
  asesorId: string
  asesor: { nama: string; jabatan?: string | null; role: string }
}

/** Panel penampil tiga asesor yang ditetapkan operator untuk sebuah pengajuan. */
export function AsesorDitetapkanPanel({
  ditetapkan,
  userId,
  bisaLihatPeringatan = true,
}: {
  ditetapkan: Ditetapkan[]
  /** id pengguna saat ini — ditandai "Anda" bila termasuk yang ditetapkan. */
  userId?: string
  bisaLihatPeringatan?: boolean
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BadgeCheck className="h-5 w-5 text-primary" /> Asesor Penilai Ditetapkan
        </CardTitle>
        <CardDescription>
          Hanya tiga asesor berikut yang dapat melakukan penilaian kewenangan klinis pada
          pengajuan ini.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {ditetapkan.length === 0 ? (
          bisaLihatPeringatan ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              <UserRoundX className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Belum ada asesor yang ditetapkan. Pengajuan belum dapat dinilai — operator perlu
                menetapkan tiga asesor penilai terlebih dahulu.
              </span>
            </div>
          ) : null
        ) : (
          <ol className="space-y-2">
            {ditetapkan.map((d, i) => (
              <li
                key={d.asesorId}
                className="flex items-center gap-3 rounded-lg border bg-muted/30 p-3"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {d.asesor.nama}
                    {userId === d.asesorId && (
                      <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-foreground">
                        Anda
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {d.asesor.jabatan || ROLE_LABELS[d.asesor.role] || d.asesor.role}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}
