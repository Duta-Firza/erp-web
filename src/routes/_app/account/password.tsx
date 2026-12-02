import { createFileRoute } from '@tanstack/react-router'
import { ChangePasswordPage } from '@/modules/iam/change-password-page'

/** Change own password (IAM-02). Outside any company: it belongs to the person, not a company. */
export const Route = createFileRoute('/_app/account/password')({
  component: ChangePasswordPage,
})
