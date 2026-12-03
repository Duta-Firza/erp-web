import { Link } from '@tanstack/react-router'
import { CalendarIcon, CheckIcon, ClockIcon, XIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ApprovalListItem } from '@/api/generated/model'
import { Avatar } from '@/components/avatar'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { formatDayRange } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ApprovalStatusBadge } from '../detail/approval-timeline'
import { requestTypeLabel } from '../labels'

const HOUR_MS = 60 * 60 * 1000

/** How long a step has waited: "2 hari", "3 jam", or less than an hour. */
export function waitingTime(
  t: ReturnType<typeof useTranslation<'approvals'>>['t'],
  since: string | null,
  now = Date.now(),
): string | undefined {
  if (!since) return undefined
  const hours = Math.floor((now - new Date(since).getTime()) / HOUR_MS)
  if (hours < 1) return t('inbox.waitingJustNow')
  if (hours < 24) return t('inbox.waitingHours', { count: hours })
  return t('inbox.waitingDays', { count: Math.floor(hours / 24) })
}

/** "Menunggu persetujuan Andi Pratama (langkah 1 dari 2)" for a pending request. */
export function waitingForLine(
  t: ReturnType<typeof useTranslation<'approvals'>>['t'],
  item: Pick<
    ApprovalListItem,
    'status' | 'step' | 'totalSteps' | 'pendingApprovers' | 'needsAssignment'
  >,
): string | undefined {
  if (item.status !== 'pending') return undefined
  if (item.needsAssignment || item.pendingApprovers.length === 0)
    return t('inbox.waitingAssignment')
  const names = item.pendingApprovers.map((approver) => approver.fullName).join(', ')
  return item.totalSteps > 1
    ? t('inbox.waitingForStep', { names, step: item.step ?? 1, total: item.totalSteps })
    : t('inbox.waitingFor', { names })
}

interface ApprovalCardProps {
  item: ApprovalListItem
  /** Where the title goes: the detail page, or a panel beside the list. */
  open:
    | { to: '/$company/approvals/$instanceId'; params: { company: string; instanceId: string } }
    | { onClick: () => void }
  /** The decision buttons ("Tolak", "Setujui"), in the "Menunggu" view. */
  onDecide?: (mode: 'approve' | 'reject') => void
  decisionsDisabled?: boolean
  /** Show the outcome and my decision (Riwayat) or the status (Semua) instead. */
  variant: 'pending' | 'decided' | 'overview'
  selected?: boolean
  children?: ReactNode
}

/**
 * One request in the approvals lists (APR-02): the requester's photo, name and position, the type
 * and the card's title, subtitle and period from `describe`, "Langkah 1 dari 2", how long it has
 * waited, and on phones the "Tolak" and "Setujui" buttons (44 px).
 */
export function ApprovalCard({
  item,
  open,
  onDecide,
  decisionsDisabled,
  variant,
  selected,
}: ApprovalCardProps) {
  const { t, i18n } = useTranslation('approvals')
  const language = i18n.resolvedLanguage ?? 'id'
  const waited = waitingTime(t, item.stepStartedAt)
  const title = (
    <>
      <span className="block text-base font-semibold text-pretty">{item.card.title}</span>
      {item.card.subtitle && (
        <span className="block text-sm text-muted-foreground">{item.card.subtitle}</span>
      )}
    </>
  )

  return (
    <article
      className={cn(
        'grid gap-3 rounded-xl border bg-card p-4',
        selected && 'border-l-4 border-l-primary',
      )}
    >
      <div className="flex items-start gap-3">
        <Avatar name={item.requester.fullName} src={item.requester.avatarUrl} decorative />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{item.requester.fullName}</p>
          {item.requester.positionTitle && (
            <p className="truncate text-sm text-muted-foreground">{item.requester.positionTitle}</p>
          )}
        </div>
        {variant === 'overview' && <ApprovalStatusBadge status={item.status} />}
        {variant === 'decided' && item.myAction && (
          <StatusBadge status={item.myAction.action === 'approve' ? 'success' : 'danger'}>
            {item.myAction.action === 'approve' ? t('inbox.myApproved') : t('inbox.myRejected')}
          </StatusBadge>
        )}
      </div>
      <div className="grid gap-1">
        <p className="text-sm text-muted-foreground">
          {requestTypeLabel(t, item.requestType)}
          {variant !== 'decided' && item.status === 'pending' && item.totalSteps > 1 && (
            <> · {t('inbox.stepOf', { step: item.step ?? 1, total: item.totalSteps })}</>
          )}
        </p>
        {'to' in open ? (
          <Link
            to={open.to}
            params={open.params}
            className="rounded-sm underline-offset-4 hover:underline focus-visible:outline-offset-2"
          >
            {title}
          </Link>
        ) : (
          <button
            type="button"
            onClick={open.onClick}
            className="rounded-sm text-left underline-offset-4 hover:underline focus-visible:outline-offset-2"
          >
            {title}
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        {item.card.period && (
          <span className="flex items-center gap-1.5">
            <CalendarIcon className="size-4" aria-hidden="true" />
            {formatDayRange(item.card.period.from, item.card.period.to, language)}
          </span>
        )}
        {variant === 'pending' && waited && (
          <span className="flex items-center gap-1.5">
            <ClockIcon className="size-4" aria-hidden="true" />
            {t('inbox.waiting', { time: waited })}
          </span>
        )}
        {variant === 'overview' && waitingForLine(t, item) && (
          <span className="flex items-center gap-1.5">
            <ClockIcon className="size-4" aria-hidden="true" />
            {waitingForLine(t, item)}
          </span>
        )}
      </div>
      {onDecide && (
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={decisionsDisabled}
            onClick={() => onDecide('reject')}
          >
            <XIcon aria-hidden="true" />
            {t('decision.reject')}
          </Button>
          <Button type="button" disabled={decisionsDisabled} onClick={() => onDecide('approve')}>
            <CheckIcon aria-hidden="true" />
            {t('decision.approve')}
          </Button>
        </div>
      )}
    </article>
  )
}
