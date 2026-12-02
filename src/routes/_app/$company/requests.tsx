import { createFileRoute } from '@tanstack/react-router'
import { ClipboardListIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ComingSoonPage } from '@/components/coming-soon-page'

export const Route = createFileRoute('/_app/$company/requests')({
  component: RequestsPage,
})

function RequestsPage() {
  const { t } = useTranslation()
  return (
    <ComingSoonPage
      title={t('pages.requests.title')}
      description={t('pages.requests.description')}
      message={t('pages.requests.comingSoon')}
      icon={ClipboardListIcon}
    />
  )
}
