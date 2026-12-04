import { keepPreviousData } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon, SearchXIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useGetMyLeaveLedger, useListMyLeaveBalances } from '@/api/generated/endpoints/leave/leave'
import type { LeaveBalance } from '@/api/generated/model'
import { useActiveCompany } from '@/app/navigation'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { formatDay, todayIn, useCompanyTimezone } from '@/modules/people/dates'
import { formatDays, LeaveColorDot } from '../leave-parts'
import { LedgerList } from '../ledger/ledger-list'

/** The same day one leave year earlier or later (`YYYY-MM-DD`). */
export function shiftYear(date: string, years: number): string {
  const year = Number(date.slice(0, 4)) + years
  return `${String(year).padStart(4, '0')}${date.slice(4)}`
}

function SummaryTiles({ balance }: { balance: LeaveBalance }) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const tiles = [
    ['entitled', balance.entitled],
    ['carriedIn', balance.carriedIn],
    ['used', balance.used],
    ['scheduled', balance.scheduled],
    ['pending', balance.pending],
    ['adjusted', balance.adjusted],
    ['expired', balance.expired],
    ['balance', balance.balance],
  ] as const
  return (
    <ul
      aria-label={t('balance.summary')}
      className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8"
    >
      {tiles.map(([id, value]) => (
        <li key={id}>
          <Card size="sm" className="h-full gap-0">
            <CardContent className="grid gap-0.5">
              <p className="text-xs font-medium text-muted-foreground">
                {t(`balance.tiles.${id}`)}
              </p>
              <p className="text-lg font-semibold tracking-tight tabular-nums">
                {t('request.days', { count: value, days: formatDays(value, language) })}
              </p>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  )
}

interface BalanceDetailPageProps {
  leaveTypeId: string
  /** Any date of the leave year; the current one when missing. */
  period?: string
  onPeriodChange: (period: string) => void
}

/**
 * "Detail saldo" (`/$company/leave/balances/$leaveTypeId`, LEV-06): a leave-year switcher, the
 * year's numbers (Hak, Terbawa, Terpakai, Terjadwal, Menunggu, Penyesuaian, Hangus, Saldo) and the
 * LEV-03 ledger, as a table from 1024 px.
 */
export function BalanceDetailPage({ leaveTypeId, period, onPeriodChange }: BalanceDetailPageProps) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const today = todayIn(useCompanyTimezone())
  const balances = useListMyLeaveBalances(period ? { periodStart: period } : undefined, {
    query: { placeholderData: keepPreviousData, retry: false },
  })
  const ledger = useGetMyLeaveLedger(
    { leaveTypeId, ...(period && { periodStart: period }) },
    { query: { placeholderData: keepPreviousData, retry: false } },
  )
  const balance = balances.data?.find((item) => item.leaveType.id === leaveTypeId)
  const code = company?.code.toLowerCase() ?? ''
  const back = (
    <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
      <Link to="/$company/leave" params={{ company: code }}>
        <ArrowLeftIcon aria-hidden="true" />
        {t('balance.back')}
      </Link>
    </Button>
  )

  if (balances.isSuccess && !balance) {
    return (
      <>
        {back}
        <PageHeader title={t('my.balances')} />
        <EmptyState icon={SearchXIcon} title={t('balance.notFound')} />
      </>
    )
  }

  const start = balance?.period.start
  // The next leave year opens once this one ended, or when leave is already scheduled in it.
  const canGoNext = Boolean(
    balance && (balance.period.end < today || balance.nextPeriodScheduled > 0),
  )
  return (
    <>
      {back}
      <PageHeader
        title={balance?.leaveType.name ?? t('my.balances')}
        description={
          balance
            ? t('my.available', {
                count: balance.available,
                days: formatDays(balance.available, language),
              })
            : undefined
        }
      />
      <QueryStates
        query={balances}
        loading={<Skeleton className="h-64 w-full rounded-xl" aria-busy="true" />}
      >
        {balance && start && (
          <div className="grid min-w-0 gap-6">
            <nav
              aria-label={t('balance.year')}
              className="flex min-w-0 items-center justify-between gap-2 rounded-xl border bg-card p-1 sm:justify-start"
            >
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onPeriodChange(shiftYear(start, -1))}
              >
                <ChevronLeftIcon aria-hidden="true" />
                <span className="sr-only">{t('balance.previous')}</span>
              </Button>
              <p className="min-w-0 text-center text-sm" aria-live="polite">
                <span className="flex items-center justify-center gap-2 font-medium">
                  <LeaveColorDot color={balance.leaveType.color} />
                  {t('balance.yearLabel', { year: start.slice(0, 4) })}
                </span>
                <span className="block text-muted-foreground tabular-nums">
                  {t('balance.period', {
                    start: formatDay(balance.period.start, language),
                    end: formatDay(balance.period.end, language),
                  })}
                </span>
              </p>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={!canGoNext}
                onClick={() => onPeriodChange(shiftYear(start, 1))}
              >
                <ChevronRightIcon aria-hidden="true" />
                <span className="sr-only">{t('balance.next')}</span>
              </Button>
            </nav>
            <SummaryTiles balance={balance} />
            <section aria-labelledby="balance-ledger" className="grid min-w-0 gap-3">
              <h2 id="balance-ledger" className="text-base font-semibold">
                {t('balance.ledger')}
              </h2>
              <QueryStates query={ledger} loading={<Skeleton className="h-40 w-full rounded-xl" />}>
                {ledger.data && <LedgerList ledger={ledger.data} table={isDesktop} />}
              </QueryStates>
            </section>
          </div>
        )}
      </QueryStates>
    </>
  )
}
