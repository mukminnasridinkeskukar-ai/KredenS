'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Loader2, ShieldCheck, UserCheck, UserX, Users } from 'lucide-react'
import { ROLE_LABELS } from '@/lib/constants'

type Akun = {
  id: string
  nama: string
  email: string
  role: string
  nip: string | null
  instansi: string | null
  telepon: string | null
  statusAkun: string
  createdAt: string
}

type Tab = 'PENDING' | 'AKTIF' | 'DITOLAK'

const TABS: { key: Tab; label: string }[] = [
  { key: 'PENDING', label: 'Menunggu Verifikasi' },
  { key: 'AKTIF', label: 'Aktif' },
  { key: 'DITOLAK', label: 'Ditolak' },
]

export function VerifikasiAkunClient() {
  const [tab, setTab] = useState<Tab>('PENDING')
  const [akun, setAkun] = useState<Akun[]>([])
  const [hitung, setHitung] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [tolak, setTolak] = useState<Akun | null>(null)

  const muat = useCallback(async (t: Tab) => {
    const res = await fetch(`/api/operator/akun?status=${t}`)
    if (res.ok) {
      const data = await res.json()
      setAkun(data.akun ?? [])
      setHitung(data.hitung ?? {})
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    let cancelled = false
    fetch(`/api/operator/akun?status=${tab}`)
      .then(async (res) => {
        if (cancelled) return
        if (res.ok) {
          const data = await res.json()
          setAkun(data.akun ?? [])
          setHitung(data.hitung ?? {})
        }
        setLoading(false)
      })
      .catch(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [tab])

  function pilihTab(t: Tab) {
    if (t === tab) return
    setTab(t)
    setLoading(true)
  }

  async function aksi(user: Akun, jenis: 'VERIFIKASI' | 'TOLAK') {
    setBusyId(user.id)
    const res = await fetch('/api/operator/akun', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: user.id, aksi: jenis }),
    })
    setBusyId('')
    if (res.ok) {
      const d = await res.json()
      toast.success(d.message ?? 'Tersimpan')
      setTolak(null)
      muat(tab)
    } else {
      const d = await res.json().catch(() => ({}))
      toast.error(d.error ?? 'Gagal menyimpan')
    }
  }

  const Badge = ({ s }: { s: string }) => {
    const style =
      s === 'AKTIF'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : s === 'PENDING'
          ? 'bg-amber-50 text-amber-700 border-amber-200'
          : 'bg-red-50 text-red-700 border-red-200'
    const label = s === 'AKTIF' ? 'Aktif' : s === 'PENDING' ? 'Menunggu' : 'Ditolak'
    return <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style}`}>{label}</span>
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Verifikasi Akun</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Periksa pendaftaran akun mandiri — hanya untuk peran Asesi, Asesor, dan Pimpinan
          Fasyankes. Akun baru dapat masuk setelah Anda memverifikasinya.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => pilihTab(t.key)}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
              tab === t.key
                ? 'border-primary bg-primary text-primary-foreground'
                : 'bg-card text-muted-foreground hover:bg-muted'
            }`}
          >
            {t.label}
            {hitung[t.key] ? (
              <span className="ml-1.5 rounded-full bg-black/10 px-1.5 text-xs font-bold">
                {hitung[t.key]}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : akun.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <Users className="h-12 w-12 text-muted-foreground/40" />
            <p className="font-semibold">
              {tab === 'PENDING' && 'Tidak ada pendaftaran yang menunggu verifikasi.'}
              {tab === 'AKTIF' && 'Belum ada akun aktif.'}
              {tab === 'DITOLAK' && 'Belum ada akun yang ditolak.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {akun.map((u) => (
            <Card key={u.id}>
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0">
                <div className="min-w-0">
                  <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                    {u.nama} <Badge s={u.statusAkun} />
                  </CardTitle>
                  <CardDescription className="mt-1 space-x-2">
                    <span className="font-medium">{u.email}</span>
                    <span>·</span>
                    <span>{ROLE_LABELS[u.role] ?? u.role}</span>
                    {u.instansi && (
                      <>
                        <span>·</span>
                        <span>{u.instansi}</span>
                      </>
                    )}
                    {u.telepon && (
                      <>
                        <span>·</span>
                        <span>{u.telepon}</span>
                      </>
                    )}
                  </CardDescription>
                </div>
                <div className="flex shrink-0 gap-2">
                  {u.statusAkun !== 'AKTIF' && (
                    <Button
                      size="sm"
                      onClick={() => aksi(u, 'VERIFIKASI')}
                      disabled={busyId === u.id}
                    >
                      {busyId === u.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <UserCheck className="mr-1.5 h-4 w-4" />
                      )}
                      Verifikasi
                    </Button>
                  )}
                  {u.statusAkun !== 'DITOLAK' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                      onClick={() => setTolak(u)}
                      disabled={busyId === u.id}
                    >
                      <UserX className="mr-1.5 h-4 w-4" />
                      Tolak
                    </Button>
                  )}
                </div>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}

      <div className="flex items-start gap-2 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-900">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        Akun yang ditolak tidak dapat masuk ke aplikasi. Pendaftaran dapat diajukan kembali
        dengan email yang berbeda, atau Anda dapat memverifikasinya kembali kapan saja.
      </div>

      <AlertDialog open={!!tolak} onOpenChange={(o) => !o && setTolak(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tolak pendaftaran akun ini?</AlertDialogTitle>
            <AlertDialogDescription>
              {tolak?.nama} ({tolak?.email}) tidak akan dapat masuk ke aplikasi sampai akunnya
              diverifikasi kembali.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => tolak && aksi(tolak, 'TOLAK')}
            >
              Tolak Akun
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
