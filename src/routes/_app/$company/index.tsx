import { createFileRoute } from '@tanstack/react-router'
import { HouseIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ComingSoonPage } from '@/components/coming-soon-page'

export const Route = createFileRoute('/_app/$company/')({
  component: HomePage,
})

function HomePage() {
  const { t } = useTranslation()
  return (
    <ComingSoonPage
      title={t('pages.home.title')}
      description={t('pages.home.description')}
      message={t('pages.home.comingSoon')}
      icon={HouseIcon}
    />
  )
}
