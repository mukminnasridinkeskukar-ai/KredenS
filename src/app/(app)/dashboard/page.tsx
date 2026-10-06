import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { DashboardAsesi } from '@/components/kredens/dashboard-asesi'
import { DashboardPlaceholder } from '@/components/kredens/dashboard-placeholder'
import { DashboardStaf } from '@/components/kredens/staf/dashboard-staf'
import { db } from '@/lib/db'

export default async function DashboardPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) redirect('/login')

  if (session.user.role !== 'ASESI') {
    const modulSiap = [
      'OPERATOR_KREDENSIAL',
      'ASESOR',
      'MITRA_BESTARI',
      'KETUA_TIM_KREDENSIAL',
      'KEPALA_DINAS_KESEHATAN',
      'PIMPINAN_FASYANKES',
      'SUPERADMIN',
    ]
    if (!modulSiap.includes(session.user.role)) {
      return <DashboardPlaceholder role={session.user.role} nama={session.user.name ?? ''} />
    }

    // Asesor & mitra bestari hanya melihat pengajuan yang menetapkan mereka
    // sebagai salah satu dari tiga asesor penilai.
    const hanyaDitetapkan = ['ASESOR', 'MITRA_BESTARI'].includes(session.user.role)
    const pengajuanList = await db.pengajuan.findMany({
      where: hanyaDitetapkan
        ? { asesorDitetapkan: { some: { asesorId: session.user.id } } }
        : undefined,
      orderBy: { updatedAt: 'desc' },
      include: {
        user: { select: { nama: true, nip: true } },
        kewenangan: true,
      },
    })
    // Antrean verifikasi akun — relevan untuk operator & superadmin
    const akunMenunggu = ['OPERATOR_KREDENSIAL', 'SUPERADMIN'].includes(session.user.role)
        ? await db.user.count({
            where: { statusAkun: 'PENDING', role: { in: ['ASESI', 'ASESOR', 'PIMPINAN_FASYANKES'] } },
          })
        : 0
    return (
      <DashboardStaf
        role={session.user.role}
        nama={session.user.name ?? ''}
        pengajuanList={pengajuanList}
        akunMenunggu={akunMenunggu}
      />
    )
  }

  const [pengajuanList, profile] = await Promise.all([
    db.pengajuan.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        kewenangan: true,
        jadwal: { orderBy: { tanggal: 'asc' } },
      },
    }),
    db.asesiProfile.findUnique({
      where: { userId: session.user.id },
      include: { pendidikan: true, pengalaman: true, pelatihan: true },
    }),
  ])

  const biodataLengkap = (() => {
    if (!profile) return 0
    const fields = [
      profile.namaLengkapGelar,
      profile.tempatLahir,
      profile.tanggalLahir,
      profile.nik,
      profile.jenisProfesi,
      profile.levelKompetensi,
      profile.jenisKelamin,
      profile.alamat,
      profile.telepon,
      profile.statusKepegawaian,
      profile.jenjangJabatan,
      profile.tempatBekerja,
    ]
    const filled = fields.filter(Boolean).length
    const tables =
      (profile.pendidikan.length > 0 ? 1 : 0) +
      (profile.pengalaman.length > 0 ? 1 : 0) +
      (profile.pelatihan.length > 0 ? 1 : 0)
    return Math.round(((filled / fields.length) * 0.7 + (tables / 3) * 0.3) * 100)
  })()

  return <DashboardAsesi pengajuanList={pengajuanList} biodataLengkap={biodataLengkap} nama={session.user.name ?? ''} />
}
