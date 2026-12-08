import { Link } from '@tanstack/react-router'
import { CalendarCheckIcon, InfoIcon, WifiOffIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getListMyLeaveRequestsQueryKey,
  listMyLeaveRequests,
  useGetMyLeaveUsage,
  useListMyLeaveBalances,
  useListMyLeaveTypes,
} from '@/api/generated/endpoints/leave/leave'
import {
  type LeaveRequestStatus,
  type MyLeaveTypeListItem,
  LeaveRequestStatus as Statuses,
} from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { useCursorList } from '@/api/use-cursor-list'
import { useActiveCompany } from '@/app/navigation'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { LoadMore } from '@/components/load-more'
import { QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { SegmentedControl } from '@/components/segmented-control'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { YearSwitcher } from '@/components/year-switcher'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { useOnlineStatus } from '@/lib/use-online-status'
import { todayIn, useCompanyTimezone } from '@/modules/people/dates'
import { formatDays, LeaveColorDot } from '../leave-parts'
import { BalanceCard } from './balance-card'
import { LeaveRequestRows } from './leave-request-rows'

const PAGE_SIZE = 20

/**
 * "Ajukan cuti": the LEV-04 form. Disabled offline, with the reason next to it (LEV-06).
 */
export function NewLeaveButton({ className }: { className?: string }) {
  const { t } = useTranslation('leave')
  const company = useActiveCompany()
  const online = useOnlineStatus()
  if (!online) {
    return (
      <Button type="button" disabled className={className}>
        {t('my.newRequest')}
      </Button>
    )
  }
  return (
    <Button asChild className={className}>
      <Link
        to="/$company/leave/requests/new"
        params={{ company: company?.code.toLowerCase() ?? '' }}
      >
        {t('my.newRequest')}
      </Link>
    </Button>
  )
}

/** A section of "Cuti · Saya" with its heading. */
function Section({
  id,
  title,
  children,
}: {
  id: string
  title: string
  children: React.ReactNode
}) {
  return (
    <section aria-labelledby={id} className="grid min-w-0 gap-3">
      <h2 id={id} className="text-base font-semibold">
        {title}
      </h2>
      {children}
    </section>
  )
}

/**
 * "Cuti · Saya" (`/$company/leave`, LEV-06): the balance cards of the tracked types, upcoming
 * approved leave, every leave request with a status filter and a year, and the other types with
 * the days used this year. "Ajukan cuti" sticks to the bottom on phones and sits in the page
 * header from 1024 px. Offline, the last loaded data shows and the button is disabled.
 */
export function MyLeavePage() {
  const { t } = useTranslation('leave')
  const company = useActiveCompany()
  const online = useOnlineStatus()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const today = todayIn(useCompanyTimezone())
  const code = company?.code.toLowerCase() ?? ''
  const balances = useListMyLeaveBalances(undefined, { query: { retry: false } })
  const notEmployee = isApiProblem(balances.error) && balances.error.code === 'NOT_AN_EMPLOYEE'

  if (notEmployee) {
    return (
      <EmptyState
        illustration="thinking"
        illustrationSize="sm"
        title={t('request.notEmployee')}
        description={t('request.notEmployeeHint')}
      />
    )
  }

  return (
    <div className="grid min-w-0 gap-8">
      {!online && (
        <p className="flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning">
          <WifiOffIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            {t('my.offlineData')} {t('request.offline')}
          </span>
        </p>
      )}
      <Section id="leave-balances" title={t('my.balances')}>
        <QueryStates
          query={balances}
          loading={<Skeleton className="h-40 w-full rounded-xl" aria-busy="true" />}
        >
          {balances.data &&
            (balances.data.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('my.noBalances')}</p>
            ) : (
              <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {balances.data.map((balance) => (
                  <li key={balance.leaveType.id} className="min-w-0">
                    <BalanceCard balance={balance} today={today} code={code} />
                  </li>
                ))}
              </ul>
            ))}
        </QueryStates>
      </Section>
      <UpcomingLeave today={today} code={code} table={isDesktop} />
      <MyLeaveRequests code={code} table={isDesktop} today={today} />
      <OtherLeaveTypes today={today} />
      {!isDesktop && (
        <StickyActionBar>
          <NewLeaveButton />
        </StickyActionBar>
      )}
    </div>
  )
}

function UpcomingLeave({ today, code, table }: { today: string; code: string; table: boolean }) {
  const { t } = useTranslation('leave')
  const params = { status: Statuses.approved, from: today, limit: PAGE_SIZE }
  const list = useCursorList({
    queryKey: getListMyLeaveRequestsQueryKey(params),
    fetchPage: (cursor, signal) => listMyLeaveRequests({ ...params, cursor }, { signal }),
  })
  // Soonest first: the list comes newest first.
  const items = [...(list.items ?? [])].sort((a, b) => a.startDate.localeCompare(b.startDate))
  return (
    <Section id="leave-upcoming" title={t('my.upcoming')}>
      <QueryStates query={list} loading={<Skeleton className="h-24 w-full rounded-xl" />}>
        {list.items &&
          (items.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <CalendarCheckIcon className="size-4 shrink-0" aria-hidden="true" />
              {t('my.noUpcoming')}
            </p>
          ) : (
            <LeaveRequestRows requests={items} code={code} label={t('my.upcoming')} table={table} />
          ))}
      </QueryStates>
    </Section>
  )
}

type StatusFilter = LeaveRequestStatus | 'all'

function MyLeaveRequests({ code, table, today }: { code: string; table: boolean; today: string }) {
  const { t } = useTranslation('leave')
  const [status, setStatus] = useState<StatusFilter>('all')
  const currentYear = Number(today.slice(0, 4))
  const [year, setYear] = useState(currentYear)
  const params = {
    ...(status !== 'all' && { status }),
    year,
    limit: PAGE_SIZE,
  }
  const list = useCursorList({
    queryKey: getListMyLeaveRequestsQueryKey(params),
    fetchPage: (cursor, signal) => listMyLeaveRequests({ ...params, cursor }, { signal }),
  })
  const options: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: t('my.statusAll') },
    ...Object.values(Statuses).map((value) => ({ value, label: t(`detail.status.${value}`) })),
  ]
  return (
    <Section id="leave-requests" title={t('my.requests')}>
      <div className="grid min-w-0 gap-3 lg:flex lg:items-center lg:justify-between">
        <SegmentedControl
          label={t('my.statusFilter')}
          value={status}
          options={options}
          onValueChange={setStatus}
        />
        <YearSwitcher
          label={t('my.year')}
          year={year}
          max={currentYear + 1}
          onYearChange={setYear}
        />
      </div>
      <QueryStates query={list} loading={<Skeleton className="h-32 w-full rounded-xl" />}>
        {list.items &&
          (list.items.length === 0 ? (
            status === 'all' ? (
              <EmptyState
                illustration="empty"
                title={t('my.noRequests')}
                description={t('my.noRequestsDescription')}
                action={table ? <NewLeaveButton /> : undefined}
              />
            ) : (
              <EmptyState
                illustration="search"
                title={t('my.noRequestsFiltered')}
                description={t('my.noRequestsFilteredDescription')}
              />
            )
          ) : (
            <div className="grid gap-3">
              <LeaveRequestRows
                requests={list.items}
                code={code}
                label={t('my.requestsLabel')}
                table={table}
              />
              <LoadMore
                hasNextPage={list.hasNextPage}
                isFetchingNextPage={list.isFetchingNextPage}
                fetchNextPage={list.fetchNextPage}
              />
            </div>
          ))}
      </QueryStates>
    </Section>
  )
}

/** "Jenis cuti lainnya": the untracked types, the days used this year, and a rule sheet. */
function OtherLeaveTypes({ today }: { today: string }) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const types = useListMyLeaveTypes({ query: { retry: false } })
  const usage = useGetMyLeaveUsage(undefined, { query: { retry: false } })
  const [open, setOpen] = useState<MyLeaveTypeListItem>()
  const untracked = (types.data ?? []).filter((type) => !type.rules.tracksBalance)
  if (types.isSuccess && untracked.length === 0) return null
  const usedOf = (id: string) =>
    usage.data?.types.find((item) => item.leaveType.id === id)?.days ?? 0
  return (
    <Section id="leave-other-types" title={t('my.otherTypes')}>
      <QueryStates query={types} loading={<Skeleton className="h-24 w-full rounded-xl" />}>
        <List aria-label={t('my.otherTypesLabel')}>
          {untracked.map((type) => {
            const used = usedOf(type.id)
            return (
              <ListItem
                key={type.id}
                leading={<LeaveColorDot color={type.color} />}
                title={type.name}
                description={
                  used > 0
                    ? t('my.usedThisYear', { days: formatDays(used, language) })
                    : t('my.noneThisYear')
                }
                onClick={() => setOpen(type)}
              />
            )
          })}
        </List>
      </QueryStates>
      <ResponsiveDialog
        open={open !== undefined}
        onOpenChange={(next) => {
          if (!next) setOpen(undefined)
        }}
        title={open?.name ?? ''}
        description={open?.description ?? undefined}
        footer={
          open && open.eligibleFrom <= today ? (
            <Button asChild>
              <Link
                to="/$company/leave/requests/new"
                params={{ company: company?.code.toLowerCase() ?? '' }}
                search={{ type: open.id }}
              >
                {t('my.requestType', { type: open.name })}
              </Link>
            </Button>
          ) : undefined
        }
      >
        {open && (
          <div className="grid gap-2 text-sm">
            <h3 className="font-medium">{t('my.rules')}</h3>
            <p className="flex items-start gap-2 text-pretty text-muted-foreground">
              <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {open.ruleLine}
            </p>
          </div>
        )}
      </ResponsiveDialog>
    </Section>
  )
}
