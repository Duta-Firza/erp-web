import { createFileRoute } from '@tanstack/react-router'
import { HouseIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getGetApprovalsSummaryQueryOptions } from '@/api/generated/endpoints/approvals/approvals'
import {
  getGetMyAttendanceTodayQueryOptions,
  useGetMyAttendanceToday,
} from '@/api/generated/endpoints/attendance/attendance'
import { getListMyLeaveBalancesQueryOptions } from '@/api/generated/endpoints/leave/leave'
import { getListWorkLocationsQueryOptions } from '@/api/generated/endpoints/work-locations/work-locations'
import { HomeGreeting } from '@/app/home-greeting'
import { isEmployed, useActiveCompany } from '@/app/navigation'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { settleWithin } from '@/lib/settle-within'
import { isNotAnEmployee, TodayCard } from '@/modules/attendance/clock/today-card'
import { pageHelp } from '@/modules/help/content/page-help'
import { useMe } from '@/modules/iam/session'
import { HomeLeaveCard } from '@/modules/leave/my/home-leave-card'
import { findCompany } from '@/modules/org/active-company'
import { PushPromptCard } from '@/modules/platform/notifications/push-cards'

export const Route = createFileRoute('/_app/$company/')({
  // Home's requests start with the route chunk rather than after the first render (OPS-07). The
  // page waits, at most a second, for the ones that decide its first screen (OPS-08): the waiting
  // approvals count (a second line and a button in the greeting), the Today card (the leave card
  // sits under it) and the leave balances (the leave card). It then renders once, in its final
  // shape, instead of shifting.
  loader: async ({ context, params }) => {
    const { queryClient, me } = context
    const layout: Promise<unknown>[] = [
      queryClient.prefetchQuery(getGetMyAttendanceTodayQueryOptions()),
    ]
    const company = findCompany(me, params.company)
    if (company && isEmployed(me, company)) {
      layout.push(queryClient.prefetchQuery(getListMyLeaveBalancesQueryOptions()))
      void queryClient.prefetchQuery(getListWorkLocationsQueryOptions({ limit: 100 }))
    }
    if (company?.canApprove) {
      layout.push(queryClient.ensureQueryData(getGetApprovalsSummaryQueryOptions()))
    }
    await settleWithin(Promise.allSettled(layout))
  },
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
      <PageHeader help={pageHelp.home} title={t('pages.home.title')} className="mb-4 md:mb-6" />
      <HomeGreeting />
      {employee ? (
        <div className="grid items-start gap-4 md:grid-cols-2">
          <TodayCard />
          {/* LEV-06: the way into "Cuti" on phones, where the tab bar is full. */}
          <HomeLeaveCard />
        </div>
      ) : (
        comingSoon
      )}
      {/*
       * Push notifications (PLT-04): only while supported and still undecided on this device. Below
       * the cards, so the clock button stays in view and the card's late arrival (it waits for the
       * push config) moves nothing (OPS-07: layout shift).
       */}
      <PushPromptCard className="mt-4" />
    </>
  )
}
