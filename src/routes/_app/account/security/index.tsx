import { createFileRoute } from '@tanstack/react-router'
import { SecurityPage } from '@/modules/iam/mfa/security-page'

/** "Keamanan" (OPS-05): two-factor authentication and recovery codes. Outside any company. */
export const Route = createFileRoute('/_app/account/security/')({
  component: SecurityPage,
})
