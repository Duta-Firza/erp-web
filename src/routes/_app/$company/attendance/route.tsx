import { createFileRoute, Outlet } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/page-header'

/** "Absensi" (ATT-08): the employee's own attendance; the team and reports join as sub-tabs. */
export const Route = createFileRoute('/_app/$company/attendance')({
  component: AttendanceLayout,
})

function AttendanceLayout() {
  const { t } = useTranslation()
  return (
    <>
      <PageHeader
        title={t('pages.attendance.title')}
        description={t('pages.attendance.description')}
      />
      <Outlet />
    </>
  )
}
