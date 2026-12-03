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
  getGetApprovalQueryKey,
  useApproveApproval,
  useGetApproval,
  useReassignApproval,
  useRejectApproval,
  useWithdrawApproval,
} from '@/api/generated/endpoints/approvals/approvals'
import type { ApprovalDetail } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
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
import { requestTypeLabel } from '../labels'
import { ApprovalHistory, ApprovalStatusBadge, ApprovalSteps } from './approval-timeline'
import { decisionErrorMessage } from './decision-error'
import { DecisionSheet } from './decision-sheet'
import { ReassignSheet } from './reassign-sheet'

/** What the decision sheets show about the request: "Cuti tahunan · Budi Santoso · 10–12 Des". */
export function decisionSummary(detail: ApprovalDetail, language: string): string {
  const period = detail.card.period
    ? formatDayRange(detail.card.period.from, detail.card.period.to, language)
    : undefined
  return [detail.card.title, detail.requester.fullName, period].filter(Boolean).join(' · ')
}

type Sheet = 'approve' | 'reject' | 'withdraw' | 'reassign'

/**
 * The approval detail (`/$company/approvals/$instanceId`, APR-02): the requester, the card's facts
 * and a link to the module's page, the steps with their approvers, the history, and the actions the
 * caller may take (from `can`): "Setujui" and "Tolak", "Batalkan pengajuan", "Tugaskan ulang".
 */
export function ApprovalDetailPage({ instanceId }: { instanceId: string }) {
  const { t, i18n } = useTranslation('approvals')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const queryClient = useQueryClient()
  const online = useOnlineStatus()
  const detail = useGetApproval(instanceId)
  const [sheet, setSheet] = useState<Sheet>()
  const [error, setError] = useState<string>()
  const code = company?.code.toLowerCase() ?? ''
  const data = detail.data

  const done = async (message: string) => {
    setSheet(undefined)
    setError(undefined)
    toast.success(message)
    await queryClient.invalidateQueries({ queryKey: getGetApprovalQueryKey(instanceId) })
    // Lists and counts elsewhere (the inbox, the badge) refresh with the approvals key prefix.
    await queryClient.invalidateQueries({ queryKey: ['/api/v1/approvals'] })
  }
  const failed = async (failure: unknown) => {
    setError(decisionErrorMessage(t, tc, failure, language))
    if (isApiProblem(failure) && failure.code === 'APPROVAL_ALREADY_DECIDED') {
      await queryClient.invalidateQueries({ queryKey: getGetApprovalQueryKey(instanceId) })
    }
  }
  const approve = useApproveApproval({
    mutation: { onSuccess: () => done(t('decision.approved')), onError: failed },
  })
  const reject = useRejectApproval({
    mutation: { onSuccess: () => done(t('decision.rejected')), onError: failed },
  })
  const withdraw = useWithdrawApproval({
    mutation: {
      onSuccess: () => done(t('detail.withdrawn')),
      onError: (failure) => toast.error(decisionErrorMessage(t, tc, failure, language)),
    },
  })
  const reassign = useReassignApproval({
    mutation: { onSuccess: () => done(t('reassign.done')), onError: failed },
  })

  const notFound = isApiProblem(detail.error) && detail.error.status === 404
  const open = (next: Sheet) => {
    setError(undefined)
    setSheet(next)
  }

  return (
    <>
      <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
        <Link to="/$company/approvals" params={{ company: code }}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('detail.back')}
        </Link>
      </Button>
      {notFound ? (
        <>
          <PageHeader title={t('detail.notFoundTitle')} />
          <EmptyState icon={FileQuestionIcon} title={t('detail.notFound')} />
        </>
      ) : (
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
                <ApprovalStatusBadge status={data.status} />
              </div>
              <PageHeader
                className="mb-0 md:mb-0"
                title={data.card.title}
                description={[requestTypeLabel(t, data.requestType), data.card.subtitle]
                  .filter(Boolean)
                  .join(' · ')}
              />
              <div className="grid gap-3 rounded-xl border bg-card p-4">
                {data.card.period && (
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <CalendarIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                    {formatDayRange(data.card.period.from, data.card.period.to, language)}
                  </p>
                )}
                {data.card.facts.length > 0 && (
                  <dl className="grid gap-3 sm:grid-cols-2">
                    {data.card.facts.map((fact) => (
                      <div key={fact.label} className="min-w-0">
                        <dt className="text-sm text-muted-foreground">{fact.label}</dt>
                        <dd className="text-sm font-medium text-pretty break-words">
                          {fact.value}
                        </dd>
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
              <ApprovalSteps detail={data} />
              <ApprovalHistory history={data.history} />

              {(data.can.approve || data.can.reject || data.can.withdraw || data.can.reassign) && (
                <StickyActionBar className="flex-wrap">
                  {data.can.reassign && (
                    <Button type="button" variant="outline" onClick={() => open('reassign')}>
                      <UserRoundCogIcon aria-hidden="true" />
                      {t('reassign.title')}
                    </Button>
                  )}
                  {data.can.withdraw && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!online}
                      onClick={() => open('withdraw')}
                    >
                      {t('detail.withdraw')}
                    </Button>
                  )}
                  {data.can.reject && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!online}
                      onClick={() => open('reject')}
                    >
                      <XIcon aria-hidden="true" />
                      {t('decision.reject')}
                    </Button>
                  )}
                  {data.can.approve && (
                    <Button type="button" disabled={!online} onClick={() => open('approve')}>
                      <CheckIcon aria-hidden="true" />
                      {t('decision.approve')}
                    </Button>
                  )}
                </StickyActionBar>
              )}

              <DecisionSheet
                open={sheet === 'approve' || sheet === 'reject'}
                onOpenChange={(next) => {
                  if (!next) setSheet(undefined)
                }}
                mode={sheet === 'reject' ? 'reject' : 'approve'}
                summary={decisionSummary(data, language)}
                pending={approve.isPending || reject.isPending}
                error={error}
                onSubmit={(text) => {
                  const step = data.currentStep ?? 0
                  if (sheet === 'reject') {
                    reject.mutate({ id: instanceId, data: { step, reason: text ?? '' } })
                  } else {
                    approve.mutate({ id: instanceId, data: { step, ...(text && { note: text }) } })
                  }
                }}
              />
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
              {detail.error && !notFound && (
                <p className="text-sm text-destructive">{problemMessage(tc, detail.error)}</p>
              )}
            </div>
          )}
        </QueryStates>
      )}
    </>
  )
}
