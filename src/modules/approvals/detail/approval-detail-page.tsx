import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowLeftIcon,
  CalendarIcon,
  CheckIcon,
  ExternalLinkIcon,
  FileQuestionIcon,
  UserRoundCogIcon,
  XIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  useGetApproval,
  useReassignApproval,
  useWithdrawApproval,
} from '@/api/generated/endpoints/approvals/approvals'
import type { ApprovalDetail } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { useActiveCompany } from '@/app/navigation'
import { Avatar } from '@/components/avatar'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDayRange } from '@/lib/format'
import { refetchOnImageError } from '@/lib/presigned-image'
import { useOnlineStatus } from '@/lib/use-online-status'
import { cn } from '@/lib/utils'
import { requestTypeLabel } from '../labels'
import { invalidateApprovals } from '../use-approvals-summary'
import { ApprovalHistory, ApprovalStatusBadge, ApprovalSteps } from './approval-timeline'
import { decisionErrorMessage } from './decision-error'
import { ReassignSheet } from './reassign-sheet'
import { useDecision } from './use-decision'

/** What the decision sheets show about the request: "Cuti tahunan · Budi Santoso · 10–12 Des". */
export function decisionSummary(
  item: Pick<ApprovalDetail, 'card' | 'requester'>,
  language: string,
): string {
  const period = item.card.period
    ? formatDayRange(item.card.period.from, item.card.period.to, language)
    : undefined
  return [item.card.title, item.requester.fullName, period].filter(Boolean).join(' · ')
}

interface ApprovalDetailViewProps {
  instanceId: string
  /** `page`: the full page (h1, sticky actions on phones). `panel`: beside a list (tablet, desktop). */
  variant: 'page' | 'panel'
  /** Closes the panel. */
  onClose?: () => void
}

/**
 * The content of the approval detail (APR-02): the requester, the card's facts and a link to the
 * module's page, the steps with their approvers, the history, and the actions the caller may take
 * (from `can`): "Setujui" and "Tolak", "Batalkan pengajuan", "Tugaskan ulang".
 */
export function ApprovalDetailView({ instanceId, variant, onClose }: ApprovalDetailViewProps) {
  const { t, i18n } = useTranslation('approvals')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const queryClient = useQueryClient()
  const online = useOnlineStatus()
  const detail = useGetApproval(instanceId)
  const decision = useDecision()
  const [sheet, setSheet] = useState<'withdraw' | 'reassign'>()
  const [error, setError] = useState<string>()
  const code = company?.code.toLowerCase() ?? ''
  const data = detail.data

  const done = async (message: string) => {
    setSheet(undefined)
    setError(undefined)
    toast.success(message)
    await invalidateApprovals(queryClient)
  }
  const withdraw = useWithdrawApproval({
    mutation: {
      onSuccess: () => done(t('detail.withdrawn')),
      onError: (failure) => toast.error(decisionErrorMessage(t, tc, failure, language)),
    },
  })
  const reassign = useReassignApproval({
    mutation: {
      onSuccess: () => done(t('reassign.done')),
      onError: (failure) => setError(decisionErrorMessage(t, tc, failure, language)),
    },
  })

  if (isApiProblem(detail.error) && detail.error.status === 404) {
    return (
      <>
        {variant === 'page' && <PageHeader title={t('detail.notFoundTitle')} />}
        <EmptyState icon={FileQuestionIcon} title={t('detail.notFound')} />
      </>
    )
  }

  const decide = (mode: 'approve' | 'reject') =>
    data &&
    decision.open({
      id: data.id,
      step: data.currentStep ?? 0,
      summary: decisionSummary(data, language),
      mode,
    })
  const actions = data &&
    (data.can.approve || data.can.reject || data.can.withdraw || data.can.reassign) && (
      <>
        {data.can.reassign && (
          <Button type="button" variant="outline" onClick={() => setSheet('reassign')}>
            <UserRoundCogIcon aria-hidden="true" />
            {t('reassign.title')}
          </Button>
        )}
        {data.can.withdraw && (
          <Button
            type="button"
            variant="outline"
            disabled={!online}
            onClick={() => setSheet('withdraw')}
          >
            {t('detail.withdraw')}
          </Button>
        )}
        {data.can.reject && (
          <Button
            type="button"
            variant="outline"
            disabled={!online}
            onClick={() => decide('reject')}
          >
            <XIcon aria-hidden="true" />
            {t('decision.reject')}
          </Button>
        )}
        {data.can.approve && (
          <Button type="button" disabled={!online} onClick={() => decide('approve')}>
            <CheckIcon aria-hidden="true" />
            {t('decision.approve')}
          </Button>
        )}
      </>
    )

  return (
    <QueryStates
      query={detail}
      loading={
        <div className="grid gap-4" aria-busy="true">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      }
    >
      {data && (
        <div className="grid min-w-0 gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar
                name={data.requester.fullName}
                src={data.requester.avatarUrl}
                onImageError={refetchOnImageError(detail)}
                decorative
              />
              <div className="min-w-0">
                <p className="truncate font-medium">{data.requester.fullName}</p>
                {data.requester.positionTitle && (
                  <p className="truncate text-sm text-muted-foreground">
                    {data.requester.positionTitle}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <ApprovalStatusBadge status={data.status} />
              {onClose && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={tc('actions.close')}
                  onClick={onClose}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>
          {variant === 'page' ? (
            <PageHeader
              className="mb-0 md:mb-0"
              title={data.card.title}
              description={[requestTypeLabel(t, data.requestType), data.card.subtitle]
                .filter(Boolean)
                .join(' · ')}
            />
          ) : (
            <div className="space-y-1">
              <h2 className="text-xl font-semibold text-pretty">{data.card.title}</h2>
              <p className="text-sm text-muted-foreground">
                {[requestTypeLabel(t, data.requestType), data.card.subtitle]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          )}
          <div className="grid gap-3 rounded-xl border bg-card p-4">
            {data.card.period && (
              <p className="flex items-center gap-2 text-sm font-medium">
                <CalendarIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                {formatDayRange(data.card.period.from, data.card.period.to, language)}
              </p>
            )}
            {data.card.facts.length > 0 && (
              <dl className={cn('grid gap-3', variant === 'page' && 'sm:grid-cols-2')}>
                {data.card.facts.map((fact) => (
                  <div key={fact.label} className="min-w-0">
                    <dt className="text-sm text-muted-foreground">{fact.label}</dt>
                    <dd className="text-sm font-medium text-pretty break-words">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <Button variant="link" className="h-11 justify-self-start px-0 lg:h-9" asChild>
              <a href={`/${code}/${data.card.link}`}>
                <ExternalLinkIcon aria-hidden="true" />
                {t('detail.openRequest')}
              </a>
            </Button>
          </div>
          {variant === 'panel' && actions && <div className="flex flex-wrap gap-2">{actions}</div>}
          <ApprovalSteps detail={data} />
          <ApprovalHistory history={data.history} />
          {variant === 'page' && actions && (
            <StickyActionBar className="flex-wrap">{actions}</StickyActionBar>
          )}

          {decision.sheet}
          <ConfirmSheet
            open={sheet === 'withdraw'}
            onOpenChange={(next) => {
              if (!next) setSheet(undefined)
            }}
            title={t('detail.withdrawTitle')}
            description={t('detail.withdrawDescription', { title: data.card.title })}
            confirmLabel={t('detail.withdraw')}
            destructive
            onConfirm={() => withdraw.mutate({ id: instanceId })}
          />
          {data.can.reassign && (
            <ReassignSheet
              open={sheet === 'reassign'}
              onOpenChange={(next) => {
                if (!next) setSheet(undefined)
              }}
              detail={data}
              pending={reassign.isPending}
              error={error}
              onSubmit={({ userIds, reason }) =>
                reassign.mutate({
                  id: instanceId,
                  data: { step: data.currentStep ?? 0, userIds, reason },
                })
              }
            />
          )}
        </div>
      )}
    </QueryStates>
  )
}

/** The approval detail page (`/$company/approvals/$instanceId`), with a way back to the inbox. */
export function ApprovalDetailPage({ instanceId }: { instanceId: string }) {
  const { t } = useTranslation('approvals')
  const company = useActiveCompany()
  return (
    <>
      <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
        <Link to="/$company/approvals" params={{ company: company?.code.toLowerCase() ?? '' }}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('detail.back')}
        </Link>
      </Button>
      <ApprovalDetailView instanceId={instanceId} variant="page" />
    </>
  )
}
