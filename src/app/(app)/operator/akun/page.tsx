import { requirePageRole } from '@/lib/role-guard'
import { VerifikasiAkunClient } from './verifikasi-akun-client'

export default async function OperatorAkunPage() {
  await requirePageRole(['OPERATOR_KREDENSIAL'])
  return <VerifikasiAkunClient />
}
