import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useActiveCompany } from '@/app/navigation'
import { PageHeader } from '@/components/page-header'
import { NoAccessState } from '@/components/query-states'
import { ScheduleDetail } from '@/modules/attendance/schedules/schedule-detail'
import { useCan } from '@/modules/iam/permissions'

/** One work schedule on its own page (ATT-02, phones; larger screens show it beside the list). */
export const Route = createFileRoute('/_app/$company/settings/schedules/$scheduleId')({
  component: ScheduleRoute,
})

function ScheduleRoute() {
  const { scheduleId } = Route.useParams()
  const { t } = useTranslation('attendance')
  const company = useActiveCompany()
  const can = useCan()
  if (!company || !can('attendance.schedule.read', company.id)) {
    return (
      <>
        <PageHeader title={t('schedules.title')} />
        <NoAccessState />
      </>
    )
  }
  return <ScheduleDetail key={scheduleId} scheduleId={scheduleId} variant="page" />
}
