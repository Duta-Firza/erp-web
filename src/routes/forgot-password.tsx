import { createFileRoute } from '@tanstack/react-router'
import { ForgotPasswordPage } from '@/modules/iam/forgot-password-page'

/** Public: works with or without a session (IAM-02). */
export const Route = createFileRoute('/forgot-password')({
  component: ForgotPasswordPage,
})
