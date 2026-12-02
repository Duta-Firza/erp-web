import { createFileRoute } from '@tanstack/react-router'
import { deactivateCompany } from '@/modules/org/active-company'
import { AccountLayout } from '@/modules/people/account/account-layout'

/**
 * The account area (`/account/...`, PPL-05): the person's own settings, the same in every company,
 * so it lives outside any company and sends no `X-Company-Id`.
 */
export const Route = createFileRoute('/_app/account')({
  beforeLoad: () => deactivateCompany(),
  component: AccountLayout,
})
