import { Link } from '@tanstack/react-router'
import { ArrowLeftIcon, ClipboardPlusIcon, PencilIcon, SearchXIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetEmployee } from '@/api/generated/endpoints/employees/employees'
import {
  getListLeaveRequestsQueryKey,
  listLeaveRequests,
  useGetEmployeeLeaveLedger,
  useListEmployeeLeaveBalances,
  useListLeaveTypes,
} from '@/api/generated/endpoints/leave/leave'
import { isApiProblem } from '@/api/problem'
import { useCursorList } from '@/api/use-cursor-list'
import { useActiveCompany } from '@/app/navigation'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'
import { useCan } from '@/modules/iam/permissions'
import { todayIn, useCompanyTimezone } from '@/modules/people/dates'
import { formatDays, LeaveColorDot } from '../leave-parts'
import { LedgerList } from '../ledger/ledger-list'
import { useBalanceLines } from '../my/balance-card'
import { LeaveRequestRows } from '../my/leave-request-rows'
import { AdjustSheet } from './adjust-sheet'

/** The way back to "Kelola". */
export function ManageBackLink() {
  const { t } = useTranslation('leave')
  const company = useActiveCompany()
  return (
    <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
      <Link to="/$company/leave/manage" params={{ company: company?.code.toLowerCase() ?? '' }}>
        <ArrowLeftIcon aria-hidden="true" />
        {t('manage.employee.back')}
      </Link>
    </Button>
  )
}

/**
 * An employee's leave for HR (`/$company/leave/manage/employees/$employeeId`, LEV-08): the LEV-06
 * balance cards (a tap shows that type's ledger), the ledger, the year's requests, and "Sesuaikan
 * saldo" and "Catat cuti". Balances on the left and the ledger on the right from 1024 px.
 */
export function EmployeeLeavePage({ employeeId }: { employeeId: string }) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const can = useCan()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const today = todayIn(useCompanyTimezone())
  const code = company?.code.toLowerCase() ?? ''
  const canAdjust = Boolean(company && can('leave.balance.adjust', company.id))
  const canRecord = Boolean(company && can('leave.request.manage', company.id))
  const employee = useGetEmployee(employeeId, { query: { retry: false } })
  const balances = useListEmployeeLeaveBalances(employeeId, undefined, { query: { retry: false } })
  const types = useListLeaveTypes(undefined, { query: { enabled: canAdjust } })
  const [selected, setSelected] = useState<string>()
  const [adjusting, setAdjusting] = useState(false)
  const lines = useBalanceLines()
  const typeId = selected ?? balances.data?.[0]?.leaveType.id
  const ledger = useGetEmployeeLeaveLedger(
    employeeId,
    { leaveTypeId: typeId ?? '' },
    { query: { enabled: Boolean(typeId) } },
  )
  const year = today.slice(0, 4)
  const requestParams = { employeeId, from: `${year}-01-01`, to: `${year}-12-31`, limit: 50 }
  const requests = useCursorList({
    queryKey: getListLeaveRequestsQueryKey(requestParams),
    fetchPage: (cursor, signal) => listLeaveRequests({ ...requestParams, cursor }, { signal }),
  })

  if (isApiProblem(employee.error) && employee.error.status === 404) {
    return (
      <>
        <ManageBackLink />
        <EmptyState icon={SearchXIcon} title={t('manage.employee.notFound')} />
      </>
    )
  }
  const data = employee.data
  const ended = data?.status === 'ended'
  const actionButtons = (
    <>
      {canAdjust && balances.data && balances.data.length > 0 && (
        <Button type="button" variant="outline" onClick={() => setAdjusting(true)}>
          <PencilIcon aria-hidden="true" />
          {t('manage.employee.adjust')}
        </Button>
      )}
      {canRecord && !ended && (
        <Button asChild>
          <Link
            to="/$company/leave/manage/record"
            params={{ company: code }}
            search={{ employeeId }}
          >
            <ClipboardPlusIcon aria-hidden="true" />
            {t('manage.employee.record')}
          </Link>
        </Button>
      )}
    </>
  )
  const selectedType = balances.data?.find((item) => item.leaveType.id === typeId)

  return (
    <>
      <ManageBackLink />
      <PageHeader
        title={data?.person.fullName ?? ''}
        description={
          data
            ? t('manage.employee.description', {
                number: data.employeeNo,
                department: data.department?.name ?? '—',
              })
            : undefined
        }
        actions={
          isDesktop ? <div className="flex flex-wrap gap-2">{actionButtons}</div> : undefined
        }
      />
      <div className="grid min-w-0 items-start gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <section aria-labelledby="employee-balances" className="grid min-w-0 gap-3">
          <h2 id="employee-balances" className="text-base font-semibold">
            {t('manage.employee.balances')}
          </h2>
          <QueryStates query={balances} loading={<Skeleton className="h-40 w-full rounded-xl" />}>
            {balances.data &&
              (balances.data.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('manage.employee.noBalances')}</p>
              ) : (
                <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-1">
                  {balances.data.map((balance) => (
                    <li key={balance.leaveType.id} className="min-w-0">
                      <button
                        type="button"
                        aria-pressed={balance.leaveType.id === typeId}
                        onClick={() => setSelected(balance.leaveType.id)}
                        className={cn(
                          'grid w-full min-w-0 gap-1.5 rounded-xl border bg-card p-4 text-left transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                          balance.leaveType.id === typeId && 'border-primary bg-primary/5',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
                          <LeaveColorDot color={balance.leaveType.color} />
                          <span className="truncate">{balance.leaveType.name}</span>
                        </span>
                        <span
                          className={cn(
                            'text-xl font-semibold tabular-nums',
                            balance.available < 0 && 'text-destructive',
                          )}
                        >
                          {t('my.available', {
                            count: balance.available,
                            days: formatDays(balance.available, language),
                          })}
                        </span>
                        <span className="text-sm text-muted-foreground tabular-nums">
                          {t('my.balancePending', {
                            balance: formatDays(balance.balance, language),
                            pending: formatDays(balance.pending, language),
                          })}
                        </span>
                        {lines(balance, today).map((line) => (
                          <span
                            key={line.id}
                            className={cn(
                              'text-sm text-pretty',
                              line.tone === 'warning'
                                ? 'font-medium text-warning'
                                : 'text-muted-foreground',
                            )}
                          >
                            {line.text}
                          </span>
                        ))}
                      </button>
                    </li>
                  ))}
                </ul>
              ))}
          </QueryStates>
        </section>

        <div className="grid min-w-0 gap-8">
          {selectedType && (
            <section aria-labelledby="employee-ledger" className="grid min-w-0 gap-3">
              <h2 id="employee-ledger" className="text-base font-semibold">
                {t('manage.employee.ledger', { type: selectedType.leaveType.name })}
              </h2>
              <QueryStates query={ledger} loading={<Skeleton className="h-40 w-full rounded-xl" />}>
                {ledger.data && <LedgerList ledger={ledger.data} table={isDesktop} />}
              </QueryStates>
            </section>
          )}
          <section aria-labelledby="employee-requests" className="grid min-w-0 gap-3">
            <h2 id="employee-requests" className="text-base font-semibold">
              {t('manage.employee.requests')}
            </h2>
            <QueryStates query={requests} loading={<Skeleton className="h-32 w-full rounded-xl" />}>
              {requests.items &&
                (requests.items.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('manage.employee.noRequests')}</p>
                ) : (
                  <LeaveRequestRows
                    requests={requests.items}
                    code={code}
                    label={t('manage.employee.requests')}
                    table={isDesktop}
                  />
                ))}
            </QueryStates>
          </section>
        </div>
      </div>
      {!isDesktop && (canAdjust || canRecord) && <StickyActionBar>{actionButtons}</StickyActionBar>}
      {data && balances.data && (
        <AdjustSheet
          open={adjusting}
          onOpenChange={setAdjusting}
          employee={{ id: employeeId, fullName: data.person.fullName, ended }}
          balances={balances.data}
          types={types.data ?? []}
        />
      )}
    </>
  )
}
