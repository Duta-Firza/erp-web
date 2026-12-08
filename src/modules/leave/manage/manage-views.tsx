import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import {
  getListLeaveBalancesQueryKey,
  getListLeaveLedgerQueryKey,
  getListLeaveRequestsQueryKey,
  listLeaveBalances,
  listLeaveLedger,
  listLeaveRequests,
} from '@/api/generated/endpoints/leave/leave'
import type {
  LeaveBalanceOverviewRow,
  LeaveLedgerListRow,
  LeaveRequest,
  ListLeaveBalancesParams,
  ListLeaveLedgerParams,
  ListLeaveRequestsParams,
} from '@/api/generated/model'
import { useCursorList } from '@/api/use-cursor-list'
import { EmptyState } from '@/components/empty-state'
import { LoadMore } from '@/components/load-more'
import { QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatDayRange } from '@/lib/format'
import { cn } from '@/lib/utils'
import { formatDay } from '@/modules/people/dates'
import { formatDays, LeaveColorDot } from '../leave-parts'
import { signedDays } from '../ledger/ledger-list'
import { LeaveStatusBadge } from '../requests/leave-request-page'

const PAGE_SIZE = 50

/** Sticky header cells, wrapping. */
const headClass = 'h-auto py-2 align-bottom whitespace-normal'

interface ViewProps<P> {
  params: P
  code: string
  /** Tables from 1024 px; cards below. */
  table: boolean
  /** A search or filter is set: an empty list is a filter with no hits (BILO searches). */
  filtered: boolean
}

function useList<T>(
  queryKey: readonly unknown[],
  fetchPage: (
    cursor: string | undefined,
    signal: AbortSignal,
  ) => Promise<{ data: T[]; nextCursor: string | null }>,
) {
  return useCursorList<T>({ queryKey, fetchPage })
}

function ListFrame<T>({
  list,
  empty,
  filtered,
  children,
}: {
  list: ReturnType<typeof useCursorList<T>>
  /** The titles of the empty list, without and with a filter. */
  empty: { none: string; filtered: string }
  filtered: boolean
  children: (items: T[]) => React.ReactNode
}) {
  const { t } = useTranslation('leave')
  return (
    <QueryStates
      query={list}
      loading={<Skeleton className="h-56 w-full rounded-xl" aria-busy="true" />}
    >
      {list.items &&
        (list.items.length === 0 ? (
          filtered ? (
            <EmptyState
              illustration="search"
              title={empty.filtered}
              description={t('manage.emptyFilteredDescription')}
            />
          ) : (
            <EmptyState illustration="empty" title={empty.none} />
          )
        ) : (
          <div className="grid gap-3">
            {children(list.items)}
            <LoadMore
              hasNextPage={list.hasNextPage}
              isFetchingNextPage={list.isFetchingNextPage}
              fetchNextPage={list.fetchNextPage}
            />
          </div>
        ))}
    </QueryStates>
  )
}

/** The employee's name, linking to their leave page, with the number underneath. */
function EmployeeCell({
  employee,
  code,
}: {
  employee: { id: string; fullName: string; employeeNo: string }
  code: string
}) {
  return (
    <div className="grid min-w-0">
      <Link
        to="/$company/leave/manage/employees/$employeeId"
        params={{ company: code, employeeId: employee.id }}
        className="font-medium break-words underline-offset-4 hover:underline"
      >
        {employee.fullName}
      </Link>
      <span className="truncate text-xs text-muted-foreground">{employee.employeeNo}</span>
    </div>
  )
}

/**
 * "Saldo" (LEV-08): one row per employment for a tracked type and leave year, with every number
 * of the year; an ended employment shows its final balance ("Saldo akhir").
 */
export function BalancesView({
  params,
  code,
  table,
  filtered,
}: ViewProps<ListLeaveBalancesParams>) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const days = (value: number) => formatDays(value, language)
  const list = useList<LeaveBalanceOverviewRow>(
    getListLeaveBalancesQueryKey({ ...params, limit: PAGE_SIZE }),
    (cursor, signal) => listLeaveBalances({ ...params, limit: PAGE_SIZE, cursor }, { signal }),
  )
  const columns = [
    'entitled',
    'carriedIn',
    'used',
    'scheduled',
    'pending',
    'adjusted',
    'expired',
    'balance',
    'available',
  ] as const
  return (
    <ListFrame
      list={list}
      filtered={filtered}
      empty={{ none: t('manage.balances.empty'), filtered: t('manage.balances.emptyFiltered') }}
    >
      {(rows) =>
        table ? (
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table aria-label={t('manage.balances.label')} className="table-fixed text-sm">
              <TableHeader className="text-xs">
                <TableRow>
                  <TableHead className={cn(headClass, 'w-[20%] px-4')}>
                    {t('manage.balances.columns.employee')}
                  </TableHead>
                  {columns.map((column) => (
                    <TableHead key={column} className={cn(headClass, 'text-right last:pr-4')}>
                      {t(`manage.balances.columns.${column}`)}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.employee.id} className="align-top">
                    <TableCell className="px-4 whitespace-normal">
                      <EmployeeCell employee={row.employee} code={code} />
                      {row.final && (
                        <StatusBadge status="neutral" className="mt-1">
                          {t('manage.balances.final')}
                        </StatusBadge>
                      )}
                    </TableCell>
                    {columns.map((column) => (
                      <TableCell
                        key={column}
                        className={cn(
                          'text-right tabular-nums last:pr-4',
                          (column === 'available' || column === 'balance') && 'font-medium',
                          row.balance[column] < 0 && 'text-destructive',
                        )}
                      >
                        {days(row.balance[column])}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <ul aria-label={t('manage.balances.label')} className="grid gap-3 md:grid-cols-2">
            {rows.map((row) => (
              <li key={row.employee.id} className="min-w-0">
                <Link
                  to="/$company/leave/manage/employees/$employeeId"
                  params={{ company: code, employeeId: row.employee.id }}
                  className="grid h-full min-w-0 content-start gap-1 rounded-xl border bg-card p-4 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <span className="grid min-w-0">
                      <span className="truncate font-medium">{row.employee.fullName}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {row.employee.employeeNo}
                      </span>
                    </span>
                    {row.final && (
                      <StatusBadge status="neutral">{t('manage.balances.final')}</StatusBadge>
                    )}
                  </div>
                  <p
                    className={cn(
                      'text-lg font-semibold tabular-nums',
                      row.balance.available < 0 && 'text-destructive',
                    )}
                  >
                    {t('manage.balances.available', { days: days(row.balance.available) })}
                  </p>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {t('manage.balances.line', {
                      balance: days(row.balance.balance),
                      pending: days(row.balance.pending),
                      used: days(row.balance.used),
                    })}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )
      }
    </ListFrame>
  )
}

/** "Pengajuan" (LEV-08): every leave request of a period; each opens the LEV-05 detail. */
export function RequestsView({
  params,
  code,
  table,
  filtered,
}: ViewProps<ListLeaveRequestsParams>) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const list = useList<LeaveRequest>(
    getListLeaveRequestsQueryKey({ ...params, limit: PAGE_SIZE }),
    (cursor, signal) => listLeaveRequests({ ...params, limit: PAGE_SIZE, cursor }, { signal }),
  )
  const daysOf = (request: LeaveRequest) =>
    t('request.days', { count: request.daysCount, days: formatDays(request.daysCount, language) })
  return (
    <ListFrame
      list={list}
      filtered={filtered}
      empty={{ none: t('manage.requests.empty'), filtered: t('manage.requests.emptyFiltered') }}
    >
      {(rows) =>
        table ? (
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table aria-label={t('manage.requests.label')} className="table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className={cn(headClass, 'w-[20%] px-4')}>
                    {t('manage.requests.columns.employee')}
                  </TableHead>
                  <TableHead className={cn(headClass, 'w-[20%]')}>
                    {t('manage.requests.columns.type')}
                  </TableHead>
                  <TableHead className={headClass}>{t('manage.requests.columns.dates')}</TableHead>
                  <TableHead className={cn(headClass, 'w-20')}>
                    {t('manage.requests.columns.days')}
                  </TableHead>
                  <TableHead className={cn(headClass, 'w-32')}>
                    {t('manage.requests.columns.status')}
                  </TableHead>
                  <TableHead className={cn(headClass, 'w-36 pr-4')}>
                    {t('manage.requests.columns.origin')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((request) => (
                  <TableRow key={request.id} className="align-top">
                    <TableCell className="px-4 whitespace-normal font-medium">
                      {request.employee.fullName}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <Link
                        to="/$company/leave/requests/$requestId"
                        params={{ company: code, requestId: request.id }}
                        className="flex min-w-0 items-center gap-2 underline-offset-4 hover:underline"
                      >
                        <LeaveColorDot color={request.leaveType.color} />
                        <span className="break-words">{request.leaveType.name}</span>
                      </Link>
                    </TableCell>
                    <TableCell className="whitespace-normal tabular-nums">
                      {formatDayRange(request.startDate, request.endDate, language)}
                    </TableCell>
                    <TableCell className="tabular-nums">{daysOf(request)}</TableCell>
                    <TableCell>
                      <LeaveStatusBadge status={request.status} />
                    </TableCell>
                    <TableCell className="pr-4 text-sm whitespace-normal">
                      {t(`manage.filters.origins.${request.origin}`)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <ul aria-label={t('manage.requests.label')} className="grid gap-3 md:grid-cols-2">
            {rows.map((request) => (
              <li key={request.id} className="min-w-0">
                <Link
                  to="/$company/leave/requests/$requestId"
                  params={{ company: code, requestId: request.id }}
                  className="grid h-full min-w-0 content-start gap-1.5 rounded-xl border bg-card p-4 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <span className="truncate font-medium">{request.employee.fullName}</span>
                    <LeaveStatusBadge status={request.status} />
                  </div>
                  <p className="flex min-w-0 items-center gap-2 text-sm">
                    <LeaveColorDot color={request.leaveType.color} />
                    <span className="truncate">{request.leaveType.name}</span>
                  </p>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {formatDayRange(request.startDate, request.endDate, language)} ·{' '}
                    {daysOf(request)}
                  </p>
                  {request.origin === 'hr' && (
                    <StatusBadge status="info" className="justify-self-start">
                      {t('detail.recordedByHr')}
                    </StatusBadge>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )
      }
    </ListFrame>
  )
}

/** "Mutasi" (LEV-08): the ledger rows of a period across employees. */
export function LedgerView({ params, code, table, filtered }: ViewProps<ListLeaveLedgerParams>) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const list = useList<LeaveLedgerListRow>(
    getListLeaveLedgerQueryKey({ ...params, limit: PAGE_SIZE }),
    (cursor, signal) => listLeaveLedger({ ...params, limit: PAGE_SIZE, cursor }, { signal }),
  )
  const amount = (row: LeaveLedgerListRow) => (
    <span
      className={cn('font-medium tabular-nums', row.days > 0 ? 'text-success' : 'text-foreground')}
    >
      {signedDays(row.days, language)}
    </span>
  )
  return (
    <ListFrame
      list={list}
      filtered={filtered}
      empty={{ none: t('manage.ledger.empty'), filtered: t('manage.ledger.emptyFiltered') }}
    >
      {(rows) =>
        table ? (
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table aria-label={t('manage.ledger.label')} className="table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className={cn(headClass, 'w-32 px-4')}>
                    {t('manage.ledger.columns.date')}
                  </TableHead>
                  <TableHead className={cn(headClass, 'w-[20%]')}>
                    {t('manage.ledger.columns.employee')}
                  </TableHead>
                  <TableHead className={cn(headClass, 'w-[16%]')}>
                    {t('manage.ledger.columns.type')}
                  </TableHead>
                  <TableHead className={headClass}>{t('manage.ledger.columns.entry')}</TableHead>
                  <TableHead className={cn(headClass, 'w-24 pr-4 text-right')}>
                    {t('manage.ledger.columns.days')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id} className="align-top">
                    <TableCell className="px-4 tabular-nums">
                      {formatDay(row.effectiveDate, language)}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <EmployeeCell employee={row.employee} code={code} />
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <span className="flex min-w-0 items-center gap-2">
                        <LeaveColorDot color={row.leaveType.color} />
                        <span className="break-words">{row.leaveType.name}</span>
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <p>{row.label}</p>
                      {row.note && <p className="text-sm text-muted-foreground">{row.note}</p>}
                      {row.createdBy && (
                        <p className="text-xs text-muted-foreground">
                          {t('manage.ledger.by', { name: row.createdBy.fullName })}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="pr-4 text-right">{amount(row)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <ul
            aria-label={t('manage.ledger.label')}
            className="divide-y overflow-hidden rounded-xl border bg-card"
          >
            {rows.map((row) => (
              <li key={row.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="grid min-w-0 gap-0.5">
                  <p className="text-sm font-medium text-pretty">{row.label}</p>
                  <p className="text-sm text-muted-foreground">
                    {row.employee.fullName} · {formatDay(row.effectiveDate, language)}
                  </p>
                  <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    <LeaveColorDot color={row.leaveType.color} className="size-2.5" />
                    {row.leaveType.name}
                    {row.note && ` · ${row.note}`}
                  </p>
                </div>
                <div className="shrink-0 text-sm">{amount(row)}</div>
              </li>
            ))}
          </ul>
        )
      }
    </ListFrame>
  )
}
