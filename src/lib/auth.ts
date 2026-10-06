import type { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { db } from '@/lib/db'
import { verifyPassword } from '@/lib/password'
import { ensureDbReady } from '@/lib/bootstrap'

export const authOptions: NextAuthOptions = {
  session: { strategy: 'jwt' },
  secret: process.env.NEXTAUTH_SECRET ?? 'kredens-dev-secret-change-me',
  pages: { signIn: '/login' },
  providers: [
    CredentialsProvider({
      name: 'Akun KREDENS',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Kata Sandi', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null
        // Auto-setup produksi: buat tabel + data demo bila database masih kosong.
        // Idempoten — setelah eksekusi pertama, panggilan berikutnya tanpa biaya.
        await ensureDbReady()
        const user = await db.user.findUnique({
          where: { email: credentials.email.toLowerCase().trim() },
        })
        if (!user || !user.isActive) return null
        if (!verifyPassword(credentials.password, user.passwordHash)) return null
        return {
          id: user.id,
          email: user.email,
          name: user.nama,
          role: user.role,
        } as any
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        // Saat login — data sudah segar dari authorize().
        token.id = (user as any).id
        token.role = (user as any).role
        token.nama = (user as any).name
        token.name = (user as any).name
        return token
      }
      // Setelah login — segarkan identitas dari DB setiap pemeriksaan sesi
      // agar perubahan profil (nama/peran) langsung tampil di seluruh tampilan
      // tanpa perlu login ulang. Akun yang dihapus/dinonaktifkan kehilangan
      // identitas sesinya sehingga semua guard menolak (efek: ter-logout).
      if (token?.id) {
        try {
          const dbUser = await db.user.findUnique({
            where: { id: String(token.id) },
            select: { nama: true, role: true, isActive: true },
          })
          if (!dbUser || !dbUser.isActive) {
            // Jangan kembalikan null (next-auth v4 mengabaikannya dan tetap
            // memakai token lama) — kosongkan identitasnya sebagai gantinya.
            return { ...token, id: undefined, role: undefined, nama: undefined, name: undefined, email: undefined }
          }
          token.nama = dbUser.nama
          token.name = dbUser.nama
          token.role = dbUser.role
        } catch {
          // DB sesaat tidak terjangkau — pertahankan token lama agar sesi tidak rontok.
        }
      }
      return token
    },
    async session({ session, token }) {
      if (session.user && token) {
        ;(session.user as any).id = token.id
        ;(session.user as any).role = token.role
        ;(session.user as any).nama = token.nama ?? token.name
      }
      return session
    },
  },
}
