import { requirePageRole } from '@/lib/role-guard'
import { TemplateKewenanganClient } from './template-client'

export default async function SuperadminTemplatePage() {
  await requirePageRole(['SUPERADMIN'])
  return <TemplateKewenanganClient />
}
