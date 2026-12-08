import { createFileRoute } from '@tanstack/react-router'
import { HouseIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useGetMyAttendanceToday } from '@/api/generated/endpoints/attendance/attendance'
import { HomeGreeting } from '@/app/home-greeting'
import { isEmployed, useActiveCompany } from '@/app/navigation'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { isNotAnEmployee, TodayCard } from '@/modules/attendance/clock/today-card'
import { useMe } from '@/modules/iam/session'
import { HomeLeaveCard } from '@/modules/leave/my/home-leave-card'
import { PushPromptCard } from '@/modules/platform/notifications/push-cards'

export const Route = createFileRoute('/_app/$company/')({
  component: HomePage,
})

/**
 * Home: BILO's greeting with one context line (BRD-01), then the Today card with the clock button
 * (ATT-04) and the leave card (LEV-06) for employees of the company, in the dashboard grid from
 * 768 px; the rest of the dashboard is still to come.
 */
function HomePage() {
  const { t } = useTranslation()
  const me = useMe()
  const company = useActiveCompany()
  // The card fetches the same query; here it only decides the layout. Until the API answers,
  // `/me` says whether the member is employed here, so nobody sees the layout jump.
  const today = useGetMyAttendanceToday()
  const employee = today.isPending
    ? Boolean(me && company && isEmployed(me, company))
    : !isNotAnEmployee(today.error)
  const comingSoon = (
    <EmptyState
      icon={HouseIcon}
      title={t('states.comingSoon')}
      description={t('pages.home.comingSoon')}
    />
  )
  return (
    <>
      <PageHeader title={t('pages.home.title')} className="mb-4 md:mb-6" />
      <HomeGreeting />
      {/* Push notifications (PLT-04): only while supported and still undecided on this device. */}
      <PushPromptCard className="mb-4" />
      {employee ? (
        <div className="grid items-start gap-4 md:grid-cols-2">
          <TodayCard />
          {/* LEV-06: the way into "Cuti" on phones, where the tab bar is full. */}
          <HomeLeaveCard />
        </div>
      ) : (
        comingSoon
      )}
    </>
  )
}
