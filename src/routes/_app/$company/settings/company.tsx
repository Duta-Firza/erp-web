import { createFileRoute } from '@tanstack/react-router'
import { MyCompanyPage } from '@/modules/org/my-company-page'

export const Route = createFileRoute('/_app/$company/settings/company')({
  component: MyCompanyPage,
})
