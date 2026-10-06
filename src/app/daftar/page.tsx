'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CheckCircle2, HeartPulse, Loader2, Lock, Mail, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { APP_NAME, APP_FULL_NAME, APP_VERSI, ROLE_DAFTAR_MANDIRI, ROLE_LABELS } from '@/lib/constants'

export default function DaftarPage() {
  const router = useRouter()
  const [form, setForm] = useState({
    nama: '',
    email: '',
    password: '',
    konfirmasi: '',
    role: '',
    instansi: '',
    telepon: '',
  })
  const [error, setError] = useState('')
  const [sukses, setSukses] = useState('')
  const [loading, setLoading] = useState(false)

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (form.password.length < 8) {
      setError('Kata sandi minimal 8 karakter.')
      return
    }
    if (form.password !== form.konfirmasi) {
      setError('Konfirmasi kata sandi tidak sama.')
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/daftar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setSukses(data.message ?? 'Pendaftaran berhasil.')
      } else {
        setError(data.error ?? 'Pendaftaran gagal. Silakan coba lagi.')
      }
    } catch {
      setError('Terjadi kesalahan jaringan. Silakan coba lagi.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <HeartPulse className="h-7 w-7" />
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight">{APP_NAME} — Pendaftaran Akun</h1>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">{APP_FULL_NAME}</p>
        </div>

        <div className="rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
          {sukses ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <CheckCircle2 className="h-12 w-12 text-emerald-600" />
              <h2 className="text-lg font-bold">Pendaftaran Terkirim</h2>
              <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
                {sukses} Anda akan menerima pemberitahuan setelah akun disetujui, atau hubungi
                Operator Kredensial Dinas Kesehatan untuk informasi lebih lanjut.
              </p>
              <Button className="mt-2" onClick={() => router.push('/login')}>
                Kembali ke Halaman Masuk
              </Button>
            </div>
          ) : (
            <>
              <h2 className="text-xl font-bold text-foreground">Buat Akun Baru</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Pendaftaran terbuka untuk peran <strong>Asesi</strong>, <strong>Asesor</strong>, dan{' '}
                <strong>Pimpinan Fasyankes</strong>. Akun aktif setelah diverifikasi operator.
              </p>
              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="role">Peran yang didaftarkan</Label>
                  <Select value={form.role} onValueChange={(v) => set('role', v)} required>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Pilih peran..." />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLE_DAFTAR_MANDIRI.map((r) => (
                        <SelectItem key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="nama">Nama lengkap (dengan gelar)</Label>
                  <div className="relative">
                    <UserRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="nama"
                      required
                      className="pl-9"
                      placeholder="Contoh: Ns. Ratna Kurniawati, S.Kep"
                      value={form.nama}
                      onChange={(e) => set('nama', e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="instansi">Fasyankes / Instansi</Label>
                    <Input
                      id="instansi"
                      className="pl-3"
                      placeholder="Puskesmas / RS / UPTD"
                      value={form.instansi}
                      onChange={(e) => set('instansi', e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="telepon">No. HP (opsional)</Label>
                    <Input
                      id="telepon"
                      inputMode="tel"
                      placeholder="08xx-xxxx-xxxx"
                      value={form.telepon}
                      onChange={(e) => set('telepon', e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email aktif</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      required
                      autoComplete="email"
                      className="pl-9"
                      placeholder="nama@instansi.go.id"
                      value={form.email}
                      onChange={(e) => set('email', e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="password">Kata sandi</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="password"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        className="pl-9"
                        placeholder="Minimal 8 karakter"
                        value={form.password}
                        onChange={(e) => set('password', e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="konfirmasi">Ulangi kata sandi</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="konfirmasi"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        className="pl-9"
                        placeholder="Ulangi kata sandi"
                        value={form.konfirmasi}
                        onChange={(e) => set('konfirmasi', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
                {error && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {error}
                  </p>
                )}
                <Button type="submit" className="w-full min-h-[44px]" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Memproses...
                    </>
                  ) : (
                    'Kirim Pendaftaran'
                  )}
                </Button>
              </form>
              <p className="mt-5 text-center text-sm text-muted-foreground">
                Sudah punya akun?{' '}
                <Link href="/login" className="font-semibold text-primary hover:underline">
                  Masuk di sini
                </Link>
              </p>
            </>
          )}
        </div>
        <p className="mt-4 text-center text-[10px] text-muted-foreground/70">KREDENS v{APP_VERSI}</p>
      </div>
    </div>
  )
}
