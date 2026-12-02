import { createFileRoute } from '@tanstack/react-router'
import { ResetPasswordPage } from '@/modules/iam/reset-password-page'

/** Public, opened from the email link `/reset-password#token=…` (IAM-02). */
export const Route = createFileRoute('/reset-password')({
  component: ResetPasswordPage,
})
