import type { LucideIcon } from 'lucide-react'
import {
  CircleCheckIcon,
  CircleDashedIcon,
  CircleSlashIcon,
  CircleXIcon,
  ClockIcon,
  SendIcon,
  UserRoundCogIcon,
} from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetApproval } from '@/api/generated/endpoints/approvals/approvals'
import type {
  ApprovalDetail,
  ApprovalDetailStepsItem,
  ApprovalHistoryEntry,
  ApprovalStatus,
} from '@/api/generated/model'
import { type Status, StatusBadge } from '@/components/status-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'

/** The outcome of an instance as a status badge: Menunggu, Disetujui, Ditolak, Dibatalkan. */
export const approvalStatusTone: Record<ApprovalStatus, Status> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}

export function ApprovalStatusBadge({ status }: { status: ApprovalStatus }) {
  const { t } = useTranslation('approvals')
  return <StatusBadge status={approvalStatusTone[status]}>{t(`status.${status}`)}</StatusBadge>
}

const stepTone: Record<ApprovalDetailStepsItem['status'], Status> = {
  waiting: 'neutral',
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  skipped: 'neutral',
  cancelled: 'neutral',
}

/** The steps of an instance with their approvers and statuses (APR-02 detail). */
export function ApprovalSteps({ detail }: { detail: ApprovalDetail }) {
  const { t } = useTranslation('approvals')
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="grid gap-3">
      <h2 id={titleId} className="text-base font-semibold">
        {t('detail.steps')}
      </h2>
      <ol className="grid gap-2">
        {detail.steps.map((step) => {
          const shown = step.assignees.filter((assignee) => assignee.status !== 'removed')
          return (
            <li key={step.step} className="grid gap-2 rounded-xl border bg-card p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">
                  {t('detail.stepTitle', { number: step.step })}
                </p>
                <StatusBadge status={stepTone[step.status]}>
                  {t(`stepStatus.${step.status}`)}
                </StatusBadge>
              </div>
              {step.status === 'skipped' && step.skipReason && (
                <p className="text-sm text-muted-foreground">
                  {t(`reasonCodes.${step.skipReason}`)}
                </p>
              )}
              {shown.length > 0 && (
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {shown.map((assignee) => (
                    <li key={assignee.userId} className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          assignee.status === 'approved' && 'font-medium text-success',
                          assignee.status === 'rejected' && 'font-medium text-destructive',
                          assignee.status === 'superseded' && 'text-muted-foreground',
                        )}
                      >
                        {assignee.fullName}
                      </span>
                      {assignee.source !== 'resolver' && (
                        <span className="text-muted-foreground">
                          ({t(`assigneeSource.${assignee.source}`)})
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ol>
      {detail.needsAssignment && (
        <p className="text-sm font-medium text-warning">{t('detail.needsAssignment')}</p>
      )}
    </section>
  )
}

const actionIcons: Record<ApprovalHistoryEntry['action'], LucideIcon> = {
  submit: SendIcon,
  approve: CircleCheckIcon,
  reject: CircleXIcon,
  skip: CircleSlashIcon,
  reassign: UserRoundCogIcon,
  cancel: CircleDashedIcon,
}

function entryTitle(
  t: ReturnType<typeof useTranslation<'approvals'>>['t'],
  entry: ApprovalHistoryEntry,
): string {
  const name = entry.actor.fullName ?? t('history.system')
  const step = entry.step ?? 0
  switch (entry.action) {
    case 'submit':
      return t('history.submit', { name })
    case 'approve':
      return t('history.approve', { name, step })
    case 'reject':
      return t('history.reject', { name, step })
    case 'skip':
      return t('history.skip', { step })
    case 'reassign':
      return entry.actor.type === 'system'
        ? t('history.reassignSystem', { step })
        : t('history.reassign', { name, step })
    case 'cancel':
      return entry.reasonCode === 'withdrawn' || !entry.reasonCode
        ? t('history.withdrawn', { name })
        : t('history.cancelled')
  }
}

/**
 * The history of an instance as a timeline (APR-02): submitted, approved with the note, rejected
 * with the reason, skipped with why, reassigned with the reason, withdrawn or cancelled.
 */
export function ApprovalHistory({ history }: { history: readonly ApprovalHistoryEntry[] }) {
  const { t, i18n } = useTranslation('approvals')
  const language = i18n.resolvedLanguage ?? 'id'
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="grid gap-3">
      <h2 id={titleId} className="text-base font-semibold">
        {t('detail.history')}
      </h2>
      <ol className="grid">
        {history.map((entry, index) => {
          const Icon = actionIcons[entry.action]
          const last = index === history.length - 1
          return (
            <li key={entry.id} className="relative flex gap-3 pb-4 last:pb-0">
              {!last && (
                <span
                  aria-hidden="true"
                  className="absolute top-8 bottom-0 left-4 w-px -translate-x-1/2 bg-border"
                />
              )}
              <span
                className={cn(
                  'relative flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground',
                  entry.action === 'approve' && 'bg-success/12 text-success',
                  entry.action === 'reject' && 'bg-destructive/12 text-destructive',
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 pt-1">
                <p className="text-sm font-medium text-pretty">{entryTitle(t, entry)}</p>
                {entry.reasonCode && entry.action !== 'cancel' && (
                  <p className="text-sm text-muted-foreground">
                    {t(`reasonCodes.${entry.reasonCode}`)}
                  </p>
                )}
                {entry.action === 'cancel' &&
                  entry.reasonCode &&
                  entry.reasonCode !== 'withdrawn' && (
                    <p className="text-sm text-muted-foreground">
                      {t(`reasonCodes.${entry.reasonCode}`)}
                    </p>
                  )}
                {entry.reason && (
                  <p className="mt-1 rounded-lg bg-muted px-3 py-2 text-sm text-pretty break-words">
                    {entry.reason}
                  </p>
                )}
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <ClockIcon className="size-3" aria-hidden="true" />
                  <time dateTime={entry.actedAt}>{formatDateTime(entry.actedAt, language)}</time>
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/**
 * The shared ApprovalTimeline (APR-02) for module detail pages (LEV-05, ATT-12): the steps and
 * the history of one instance, loaded by its ID.
 */
export function ApprovalTimeline({ instanceId }: { instanceId: string }) {
  const detail = useGetApproval(instanceId)
  if (detail.isPending) return <Skeleton className="h-40 w-full rounded-xl" aria-busy="true" />
  if (!detail.data) return null
  return (
    <div className="grid gap-6">
      <ApprovalSteps detail={detail.data} />
      <ApprovalHistory history={detail.data.history} />
    </div>
  )
}
