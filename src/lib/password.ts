import { randomBytes, scryptSync, timingSafeEqual } from 'crypto'

/**
 * Hash password menggunakan scrypt (Node built-in, aman & tanpa dependency
 * native — kompatibel dengan runtime serverless Vercel).
 * Format tersimpan: scrypt:<salt hex>:<hash hex>
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `scrypt:${salt}:${hash}`
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, salt, hash] = stored.split(':')
    if (scheme !== 'scrypt' || !salt || !hash) return false
    const candidate = scryptSync(password, salt, 64)
    const original = Buffer.from(hash, 'hex')
    if (candidate.length !== original.length) return false
    return timingSafeEqual(candidate, original)
  } catch {
    return false
  }
}
