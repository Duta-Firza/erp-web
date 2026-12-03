import { createFileRoute } from '@tanstack/react-router'
import { ListChecksIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ComingSoonPage } from '@/components/coming-soon-page'

export const Route = createFileRoute('/_app/$company/approvals/')({
  component: ApprovalsPage,
})

function ApprovalsPage() {
  const { t } = useTranslation()
  return (
    <ComingSoonPage
      title={t('pages.approvals.title')}
      description={t('pages.approvals.description')}
      message={t('pages.approvals.comingSoon')}
      icon={ListChecksIcon}
    />
  )
}
