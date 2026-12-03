import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowLeftIcon,
  CircleCheckIcon,
  CircleXIcon,
  PlayIcon,
  ScaleIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getGetLeaveReconciliationQueryKey,
  useGetLeaveReconciliation,
  useListLeaveTypes,
  useRunLeaveReconciliation,
} from '@/api/generated/endpoints/leave/leave'
import type { LeaveReconciliationLatestLatestIssuesItem } from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useFormat } from '@/lib/format'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { useCan } from '@/modules/iam/permissions'
import { formatDay } from '@/modules/people/dates'

function groupByCode(issues: readonly LeaveReconciliationLatestLatestIssuesItem[]) {
  const groups = new Map<string, LeaveReconciliationLatestLatestIssuesItem[]>()
  for (const issue of issues) {
    const list = groups.get(issue.code)
    if (list) list.push(issue)
    else groups.set(issue.code, [issue])
  }
  return [...groups]
}

/**
 * "Rekonsiliasi" (`/$company/leave/manage/reconciliation`, LEV-03): the last check that every
 * balance matches the ledger, "Jalankan sekarang", and the issues grouped by code. The run is
 * queued: the page refreshes while it runs.
 */
export function ReconciliationPage() {
  const { t, i18n } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const can = useCan()
  const format = useFormat()
  const queryClient = useQueryClient()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const readable = Boolean(company && can('leave.balance.read', company.id))
  const canRun = Boolean(company && can('leave.balance.adjust', company.id))
  const reconciliation = useGetLeaveReconciliation({
    query: {
      enabled: readable,
      refetchInterval: (query) => (query.state.data?.latest?.status === 'running' ? 3000 : false),
    },
  })
  const types = useListLeaveTypes(undefined, {
    query: { enabled: readable && Boolean(company && can('leave.type.read', company.id)) },
  })
  const run = useRunLeaveReconciliation({
    mutation: {
      onSuccess: async () => {
        toast.success(t('reconciliation.started'))
        await queryClient.invalidateQueries({ queryKey: getGetLeaveReconciliationQueryKey() })
      },
      onError: (error) => toast.error(problemMessage(tc, error)),
    },
  })
  const code = company?.code.toLowerCase() ?? ''

  const back = (
    <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
      <Link to="/$company/leave/manage" params={{ company: code }}>
        <ArrowLeftIcon aria-hidden="true" />
        {t('manage.reconciliationBack')}
      </Link>
    </Button>
  )
  if (!readable) {
    return (
      <>
        {back}
        <PageHeader title={t('reconciliation.title')} />
        <NoAccessState />
      </>
    )
  }

  const latest = reconciliation.data?.latest
  const typeName = (id: string | null) =>
    (id && types.data?.find((type) => type.id === id)?.name) || '—'
  const running = latest?.status === 'running'

  return (
    <>
      {back}
      <PageHeader
        title={t('reconciliation.title')}
        description={t('reconciliation.description')}
        actions={
          canRun && (
            <Button type="button" disabled={run.isPending || running} onClick={() => run.mutate()}>
              <PlayIcon aria-hidden="true" />
              {t('reconciliation.run')}
            </Button>
          )
        }
      />
      <QueryStates
        query={reconciliation}
        loading={<Skeleton className="h-40 w-full rounded-xl" aria-busy="true" />}
      >
        {!latest ? (
          <EmptyState icon={ScaleIcon} title={t('reconciliation.never')} />
        ) : (
          <div className="grid min-w-0 gap-6">
            <div className="grid gap-2 rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                {running ? (
                  <StatusBadge status="info">{t('reconciliation.running')}</StatusBadge>
                ) : latest.status === 'failed' ? (
                  <StatusBadge status="danger">{t('reconciliation.failed')}</StatusBadge>
                ) : latest.errorCount > 0 ? (
                  <StatusBadge status="danger" icon={CircleXIcon}>
                    {t('reconciliation.errors', { count: latest.errorCount })}
                  </StatusBadge>
                ) : (
                  <StatusBadge status="success" icon={CircleCheckIcon}>
                    {t('reconciliation.clean')}
                  </StatusBadge>
                )}
                {latest.issueCount - latest.errorCount > 0 && (
                  <StatusBadge status="warning" icon={TriangleAlertIcon}>
                    {t('reconciliation.warnings', { count: latest.issueCount - latest.errorCount })}
                  </StatusBadge>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                {t('reconciliation.lastRun', {
                  date: format.dateTime(latest.finishedAt ?? latest.startedAt),
                  count: latest.checkedCount,
                })}
              </p>
            </div>
            {latest.issues.length > 0 &&
              (isDesktop ? (
                <div className="overflow-hidden rounded-xl border bg-card">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="px-4">{t('reconciliation.columns.code')}</TableHead>
                        <TableHead>{t('reconciliation.columns.type')}</TableHead>
                        <TableHead>{t('reconciliation.columns.period')}</TableHead>
                        <TableHead className="px-4">{t('reconciliation.columns.detail')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {latest.issues.map((issue, index) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: issues have no ID
                        <TableRow key={index}>
                          <TableCell className="px-4 align-top">
                            <StatusBadge status={issue.severity === 'error' ? 'danger' : 'warning'}>
                              {issue.code}
                            </StatusBadge>
                          </TableCell>
                          <TableCell className="align-top">{typeName(issue.leaveTypeId)}</TableCell>
                          <TableCell className="align-top">
                            {issue.periodStart ? formatDay(issue.periodStart, language) : '—'}
                          </TableCell>
                          <TableCell className="px-4 align-top whitespace-normal">
                            <p>{issue.detail}</p>
                            {issue.employeeId && (
                              <Link
                                to="/$company/people/$employeeId"
                                params={{ company: code, employeeId: issue.employeeId }}
                                className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                              >
                                {t('reconciliation.openEmployee')}
                              </Link>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="grid gap-6">
                  {groupByCode(latest.issues).map(([issueCode, issues]) => (
                    <section key={issueCode} className="grid gap-2">
                      <h2 className="text-base font-semibold">
                        {issueCode} ({issues.length})
                      </h2>
                      <ul className="grid gap-2">
                        {issues.map((issue, index) => (
                          <li
                            // biome-ignore lint/suspicious/noArrayIndexKey: issues have no ID
                            key={index}
                            className="grid gap-1 rounded-xl border bg-card p-4 text-sm"
                          >
                            <StatusBadge
                              className="justify-self-start"
                              status={issue.severity === 'error' ? 'danger' : 'warning'}
                            >
                              {issue.severity === 'error'
                                ? t('reconciliation.error')
                                : t('reconciliation.warning')}
                            </StatusBadge>
                            <p className="font-medium">
                              {typeName(issue.leaveTypeId)}
                              {issue.periodStart && ` · ${formatDay(issue.periodStart, language)}`}
                            </p>
                            <p className="text-muted-foreground">{issue.detail}</p>
                            {issue.employeeId && (
                              <Link
                                to="/$company/people/$employeeId"
                                params={{ company: code, employeeId: issue.employeeId }}
                                className="flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline lg:min-h-0"
                              >
                                {t('reconciliation.openEmployee')}
                              </Link>
                            )}
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              ))}
          </div>
        )}
      </QueryStates>
    </>
  )
}
