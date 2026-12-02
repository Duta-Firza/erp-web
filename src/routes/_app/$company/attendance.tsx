import { createFileRoute } from '@tanstack/react-router'
import { ClockIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ComingSoonPage } from '@/components/coming-soon-page'

export const Route = createFileRoute('/_app/$company/attendance')({
  component: AttendancePage,
})

function AttendancePage() {
  const { t } = useTranslation()
  return (
    <ComingSoonPage
      title={t('pages.attendance.title')}
      description={t('pages.attendance.description')}
      message={t('pages.attendance.comingSoon')}
      icon={ClockIcon}
    />
  )
}
