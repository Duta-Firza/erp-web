import { createFileRoute } from '@tanstack/react-router'
import { CompanySettingsPage } from '@/modules/org/company-settings-page'

export const Route = createFileRoute('/_app/$company/settings/general')({
  component: CompanySettingsPage,
})
