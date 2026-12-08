import { createFileRoute } from '@tanstack/react-router'
import { SecuritySetupPage } from '@/modules/iam/mfa/security-setup-page'

/** Turning 2FA on by choice (OPS-05). The forced setup is `/two-factor-setup`, outside the app. */
export const Route = createFileRoute('/_app/account/security/setup')({
  component: SecuritySetupPage,
})
