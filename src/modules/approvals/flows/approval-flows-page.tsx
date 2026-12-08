import { Link } from '@tanstack/react-router'
import { ArrowRightIcon, GitBranchIcon, TriangleAlertIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useListApprovalFlows } from '@/api/generated/endpoints/approvals/approvals'
import type { ApprovalFlow } from '@/api/generated/model'
import { useActiveCompany } from '@/app/navigation'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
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
import { useFormat } from '@/lib/format'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { pageHelp } from '@/modules/help/content/page-help'
import { useCan } from '@/modules/iam/permissions'
import { requestTypeLabel } from '../labels'

/** The chain of a flow as chips: "Atasan langsung → HR Admin". */
export function FlowChain({ flow }: { flow: ApprovalFlow }) {
  const { t } = useTranslation('approvals')
  return (
    <ol aria-label={t('flows.chainLabel')} className="flex flex-wrap items-center gap-1.5">
      {flow.steps.map((step, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: steps are ordered and have no ID
        <li key={index} className="flex items-center gap-1.5">
          {index > 0 && (
            <ArrowRightIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
          )}
          <span className="rounded-full bg-muted px-2.5 py-1 text-sm">{step.label}</span>
        </li>
      ))}
    </ol>
  )
}

/** "Bawaan" and the warning count of a flow. */
function FlowBadges({ flow }: { flow: ApprovalFlow }) {
  const { t } = useTranslation('approvals')
  if (!flow.isDefault && flow.warnings.length === 0) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {flow.isDefault && <StatusBadge status="neutral">{t('flows.default')}</StatusBadge>}
      {flow.warnings.length > 0 && (
        <StatusBadge status="warning" icon={TriangleAlertIcon}>
          {t('flows.warningCount', { count: flow.warnings.length })}
        </StatusBadge>
      )}
    </div>
  )
}

/**
 * "Alur persetujuan" (`/$company/settings/approvals`, APR-01): each registered request type with
 * its chain of approvers, "Bawaan" while it uses the built-in default, and its warnings. Cards on
 * phones (two columns from 768 px), a table on desktop.
 */
export function ApprovalFlowsPage() {
  const { t } = useTranslation('approvals')
  const company = useActiveCompany()
  const can = useCan()
  const format = useFormat()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const readable = Boolean(company && can('approvals.flow.read', company.id))
  const flows = useListApprovalFlows({ query: { enabled: readable } })
  const code = company?.code.toLowerCase() ?? ''

  if (!readable) {
    return (
      <>
        <PageHeader help={pageHelp.approvalFlows} title={t('flows.title')} />
        <NoAccessState />
      </>
    )
  }

  const items = flows.data ?? []
  const lastChanged = (flow: ApprovalFlow) =>
    flow.updatedAt
      ? flow.updatedBy
        ? t('flows.changedBy', { date: format.date(flow.updatedAt), name: flow.updatedBy.fullName })
        : format.date(flow.updatedAt)
      : t('flows.neverChanged')

  return (
    <>
      <PageHeader
        help={pageHelp.approvalFlows}
        title={t('flows.title')}
        description={t('flows.description')}
      />
      <QueryStates
        query={flows}
        loading={
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-1" aria-busy="true">
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
          </div>
        }
      >
        {items.length === 0 ? (
          <EmptyState icon={GitBranchIcon} title={t('flows.title')} />
        ) : isDesktop ? (
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-4">{t('flows.type')}</TableHead>
                  <TableHead>{t('flows.steps')}</TableHead>
                  <TableHead>{t('flows.lastChanged')}</TableHead>
                  <TableHead className="px-4">{t('flows.warnings')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((flow) => (
                  <TableRow key={flow.requestType}>
                    <TableCell className="px-4 align-top font-medium">
                      <Link
                        to="/$company/settings/approvals/$requestType"
                        params={{ company: code, requestType: flow.requestType }}
                        className="underline-offset-4 hover:underline"
                      >
                        {requestTypeLabel(t, flow.requestType)}
                      </Link>
                      {flow.isDefault && (
                        <div className="mt-1.5">
                          <StatusBadge status="neutral">{t('flows.default')}</StatusBadge>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="align-top whitespace-normal">
                      <FlowChain flow={flow} />
                    </TableCell>
                    <TableCell className="align-top text-muted-foreground whitespace-normal">
                      {lastChanged(flow)}
                    </TableCell>
                    <TableCell className="px-4 align-top whitespace-normal">
                      {flow.warnings.length === 0 ? (
                        <span className="text-muted-foreground">{t('flows.noWarnings')}</span>
                      ) : (
                        <ul className="grid gap-1 text-sm text-warning">
                          {flow.warnings.map((warning) => (
                            <li key={`${warning.step}-${warning.code}`}>
                              {warningText(t, warning)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <ul aria-label={t('flows.listLabel')} className="grid gap-3 md:grid-cols-2">
            {items.map((flow) => (
              <li key={flow.requestType}>
                <Link
                  to="/$company/settings/approvals/$requestType"
                  params={{ company: code, requestType: flow.requestType }}
                  className="grid h-full gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-accent focus-visible:outline-offset-[-2px]"
                >
                  <span className="text-base font-semibold">
                    {requestTypeLabel(t, flow.requestType)}
                  </span>
                  <FlowChain flow={flow} />
                  <FlowBadges flow={flow} />
                  {flow.warnings.length > 0 && (
                    <ul className="grid gap-1 text-sm text-warning">
                      {flow.warnings.map((warning) => (
                        <li key={`${warning.step}-${warning.code}`}>{warningText(t, warning)}</li>
                      ))}
                    </ul>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </QueryStates>
    </>
  )
}

/** "Langkah 2 akan dialihkan ke HR Admin: jabatan ini belum ada pemegangnya." */
export function warningText(
  t: ReturnType<typeof useTranslation<'approvals'>>['t'],
  warning: { step: number; code: string },
): string {
  const known = ['user_not_member', 'position_archived', 'position_unfilled', 'role_unassigned']
  const code = known.includes(warning.code) ? warning.code : 'unknown'
  return t(`flows.warning.${code as 'unknown'}`, { step: warning.step })
}
