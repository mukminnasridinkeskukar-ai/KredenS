import type { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { db } from '@/lib/db'
import { verifyPassword } from '@/lib/password'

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
        const user = await db.user.findUnique({
          where: { email: credentials.email.toLowerCase().trim() },
        })
        if (!user || !user.isActive) return null
        // Akun hasil pendaftaran mandiri harus diverifikasi operator dulu
        if (user.statusAkun && user.statusAkun !== 'AKTIF') return null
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
        token.id = (user as any).id
        token.role = (user as any).role
        token.nama = (user as any).name
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        ;(session.user as any).id = token.id
        ;(session.user as any).role = token.role
        ;(session.user as any).nama = token.nama ?? token.name
      }
      return session
    },
  },
}
