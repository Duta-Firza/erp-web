import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronDownIcon, FileQuestionIcon, FileTextIcon, UserRoundIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getGetLeaveRequestQueryKey,
  getLeaveAttachment,
  requestLeaveCancellation,
  useGetLeaveRequest,
  useWithdrawLeaveCancellation,
  useWithdrawLeaveRequest,
} from '@/api/generated/endpoints/leave/leave'
import type { LeaveRequestDetail, LeaveRequestStatus } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { EmptyState } from '@/components/empty-state'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { type Status, StatusBadge } from '@/components/status-badge'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useOnlineStatus } from '@/lib/use-online-status'
import { cn } from '@/lib/utils'
import { uuidv7 } from '@/lib/uuid'
import { ApprovalTimeline } from '@/modules/approvals/detail/approval-timeline'
import { REASON_MAX, REASON_MIN } from '@/modules/approvals/detail/decision-sheet'
import { invalidateApprovals } from '@/modules/approvals/use-approvals-summary'
import { formatDay } from '@/modules/people/dates'
import { formatDays, LeaveColorDot } from '../leave-parts'
import { HrCancelSheet } from '../manage/hr-cancel-sheet'
import { LeaveBackLink } from './leave-request-form'
import { useLeaveDates } from './request-parts'

export const leaveStatusTone: Record<LeaveRequestStatus, Status> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}

export function LeaveStatusBadge({ status }: { status: LeaveRequestStatus }) {
  const { t } = useTranslation('leave')
  return <StatusBadge status={leaveStatusTone[status]}>{t(`detail.status.${status}`)}</StatusBadge>
}

/** The detail's problem messages for cancellations (LEV-05), or the common one. */
function useCancellationError() {
  const { t, i18n } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  return (error: unknown) => {
    if (isApiProblem(error)) {
      if (error.code === 'LEAVE_CANCELLATION_TOO_LATE') {
        const body = (error.body ?? {}) as { lastDate?: unknown }
        return t('detail.errors.LEAVE_CANCELLATION_TOO_LATE', {
          lastDate: typeof body.lastDate === 'string' ? formatDay(body.lastDate, language) : '',
        })
      }
      if (
        error.code === 'LEAVE_CANCELLATION_PENDING' ||
        error.code === 'LEAVE_REQUEST_NOT_APPROVED'
      ) {
        return t(`detail.errors.${error.code}`)
      }
    }
    return problemMessage(tc, error)
  }
}

function CancellationSheet({
  open,
  onOpenChange,
  request,
  pending,
  error,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  request: LeaveRequestDetail
  pending: boolean
  error?: string
  onSubmit: (reason: string) => void
}) {
  const { t, i18n } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const { t: ta } = useTranslation('approvals')
  const language = i18n.resolvedLanguage ?? 'id'
  const formId = useId()
  const [reason, setReason] = useState('')
  useEffect(() => {
    if (open) setReason('')
  }, [open])
  const taken = -request.periods.reduce((sum, period) => sum + period.days, 0)
  const length = reason.trim().length
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('detail.cancelTitle')}
      description={
        taken > 0
          ? t('detail.cancelReturns', { days: formatDays(taken, language) })
          : t('detail.cancelReturnsUntracked')
      }
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={pending || length < REASON_MIN || length > REASON_MAX}
          >
            {t('detail.cancelSubmit')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit(reason.trim())
        }}
      >
        <FormField
          label={t('detail.cancelReason')}
          description={ta('decision.counter', { count: length, max: REASON_MAX })}
          required
        >
          <Textarea
            value={reason}
            rows={3}
            maxLength={REASON_MAX}
            onChange={(event) => setReason(event.target.value)}
          />
        </FormField>
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
      </form>
    </ResponsiveDialog>
  )
}

/**
 * The leave detail (`/$company/leave/requests/$requestId`, LEV-05): the type, status and dates,
 * "Dicatat oleh HR", the counted days, the effect on the balance, the reason, the attachment, the
 * handover person, a cancellation block, and the shared ApprovalTimeline; the actions in a sticky
 * bar: "Batalkan pengajuan", "Ajukan pembatalan" or "Tarik permintaan pembatalan".
 */
export function LeaveRequestPage({ requestId }: { requestId: string }) {
  const { t, i18n } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const online = useOnlineStatus()
  const queryClient = useQueryClient()
  const dates = useLeaveDates()
  const cancellationError = useCancellationError()
  const request = useGetLeaveRequest(requestId)
  const [sheet, setSheet] = useState<'withdraw' | 'cancel' | 'withdrawCancellation' | 'hrCancel'>()
  const [daysOpen, setDaysOpen] = useState(false)
  const [error, setError] = useState<string>()
  const [cancelKey] = useState(uuidv7)
  const daysId = useId()

  const refresh = async (saved?: LeaveRequestDetail) => {
    if (saved) queryClient.setQueryData(getGetLeaveRequestQueryKey(requestId), saved)
    else await queryClient.invalidateQueries({ queryKey: getGetLeaveRequestQueryKey(requestId) })
    await invalidateApprovals(queryClient)
    await queryClient.invalidateQueries({
      predicate: (query) =>
        typeof query.queryKey[0] === 'string' && query.queryKey[0].startsWith('/api/v1/me/leave'),
    })
  }
  const withdraw = useWithdrawLeaveRequest({
    mutation: {
      onSuccess: async (saved) => {
        setSheet(undefined)
        toast.success(t('detail.withdrawn'))
        await refresh(saved)
      },
      onError: (failure) => toast.error(problemMessage(tc, failure)),
    },
  })
  // The Idempotency-Key goes in the request options: orval leaves headers out of the hooks.
  const cancel = useMutation({
    mutationFn: (reason: string) =>
      requestLeaveCancellation(
        requestId,
        { reason },
        { headers: { 'Idempotency-Key': cancelKey } },
      ),
    onSuccess: async () => {
      setSheet(undefined)
      toast.success(t('detail.cancelSent'))
      await refresh()
    },
    onError: (failure) => setError(cancellationError(failure)),
  })
  const withdrawCancellation = useWithdrawLeaveCancellation({
    mutation: {
      onSuccess: async () => {
        setSheet(undefined)
        toast.success(t('detail.cancellationWithdrawn'))
        await refresh()
      },
      onError: (failure) => toast.error(problemMessage(tc, failure)),
    },
  })

  if (isApiProblem(request.error) && request.error.status === 404) {
    return (
      <>
        <LeaveBackLink />
        <PageHeader title={t('detail.notFound')} />
        <EmptyState icon={FileQuestionIcon} title={t('detail.notFound')} />
      </>
    )
  }
  const data = request.data

  const openAttachment = async () => {
    try {
      const link = await getLeaveAttachment(requestId)
      window.open(link.url, '_blank', 'noopener')
    } catch (failure) {
      toast.error(problemMessage(tc, failure))
    }
  }

  return (
    <>
      <LeaveBackLink />
      <QueryStates
        query={request}
        loading={
          <div className="grid gap-4" aria-busy="true">
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
        }
      >
        {data && (
          <div className="grid min-w-0 gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:items-start">
            <div className="grid min-w-0 gap-6">
              <div className="grid gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <LeaveStatusBadge status={data.status} />
                  {data.cancellation?.status === 'pending' && (
                    <StatusBadge status="warning">{t('detail.cancellationPending')}</StatusBadge>
                  )}
                  {data.origin === 'hr' && (
                    <StatusBadge status="info">{t('detail.recordedByHr')}</StatusBadge>
                  )}
                </div>
                <PageHeader
                  className="mb-0 md:mb-0"
                  title={data.leaveType.name}
                  description={dates(data)}
                />
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <LeaveColorDot color={data.leaveType.color} />
                  {data.employee.fullName} ·{' '}
                  {t('request.days', {
                    count: data.daysCount,
                    days: formatDays(data.daysCount, language),
                  })}
                </p>
              </div>

              <section className="grid gap-2 rounded-xl border bg-card p-4">
                <h2 className="text-base font-semibold">{t('detail.days')}</h2>
                <Button
                  type="button"
                  variant="link"
                  className="h-11 justify-self-start px-0 lg:h-9"
                  aria-expanded={daysOpen}
                  aria-controls={daysId}
                  onClick={() => setDaysOpen((value) => !value)}
                >
                  <ChevronDownIcon
                    className={cn('transition-transform', daysOpen && 'rotate-180')}
                    aria-hidden="true"
                  />
                  {t('detail.showDays', { count: data.days.length })}
                </Button>
                {daysOpen && (
                  <ul id={daysId} className="grid gap-1 text-sm">
                    {data.days.map((day) => (
                      <li key={day.date} className="flex flex-wrap justify-between gap-x-3">
                        <span className={cn(!day.active && 'text-muted-foreground line-through')}>
                          {formatDay(day.date, language)}
                        </span>
                        <span className="text-muted-foreground">
                          {!day.active
                            ? t('detail.freed')
                            : day.portion === 'full'
                              ? t('request.dayReasons.counted')
                              : `${t('request.halfAmount')} (${t(`request.parts.${day.portion}`).toLowerCase()})`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {data.periods.map((period) => (
                  <p key={period.periodStart} className="text-sm font-medium">
                    {t('detail.balanceEffect', {
                      days: `${period.days > 0 ? '+' : period.days < 0 ? '−' : ''}${formatDays(Math.abs(period.days), language)}`,
                      type: data.leaveType.name,
                      year: period.periodStart.slice(0, 4),
                    })}
                  </p>
                ))}
              </section>

              <dl className="grid gap-4 rounded-xl border bg-card p-4">
                <div>
                  <dt className="text-sm text-muted-foreground">{t('detail.reason')}</dt>
                  <dd className="text-sm text-pretty break-words">{data.reason}</dd>
                </div>
                {data.attachment && (
                  <div>
                    <dt className="text-sm text-muted-foreground">{t('detail.attachment')}</dt>
                    <dd>
                      <Button
                        type="button"
                        variant="link"
                        className="h-11 px-0 lg:h-9"
                        onClick={() => void openAttachment()}
                      >
                        <FileTextIcon aria-hidden="true" />
                        {t('detail.openAttachment')}
                      </Button>
                      <span className="block truncate text-sm text-muted-foreground">
                        {data.attachment.fileName}
                      </span>
                    </dd>
                  </div>
                )}
                {data.handover && (
                  <div>
                    <dt className="text-sm text-muted-foreground">{t('detail.handover')}</dt>
                    <dd className="flex items-center gap-2 text-sm">
                      <UserRoundIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                      {data.handover.fullName}
                    </dd>
                  </div>
                )}
                {data.decisionNote && data.status === 'rejected' && (
                  <div>
                    <dt className="text-sm text-muted-foreground">{t('detail.decisionNote')}</dt>
                    <dd className="text-sm text-pretty break-words">{data.decisionNote}</dd>
                  </div>
                )}
                {data.status === 'cancelled' && data.cancelKind && (
                  <div>
                    <dt className="sr-only">{t('detail.status.cancelled')}</dt>
                    <dd className="text-sm text-muted-foreground">
                      {t(`detail.cancelReasons.${data.cancelKind}`)}
                      {data.cancelReason && ` ${data.cancelReason}`}
                    </dd>
                  </div>
                )}
              </dl>

              {data.cancellation && (
                <section className="grid gap-2 rounded-xl border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold">{t('detail.cancellation')}</h2>
                    <LeaveStatusBadge status={data.cancellation.status} />
                  </div>
                  <p className="text-sm text-muted-foreground">{t('detail.cancellationReason')}</p>
                  <p className="text-sm text-pretty break-words">{data.cancellation.reason}</p>
                  {data.cancellation.approval && (
                    <ApprovalTimeline instanceId={data.cancellation.approval.id} />
                  )}
                </section>
              )}
            </div>

            <aside className="grid min-w-0 gap-4">
              {data.approval && (
                <section className="grid gap-3 rounded-xl border bg-card p-4">
                  <h2 className="text-base font-semibold">{t('detail.approvalTitle')}</h2>
                  <ApprovalTimeline instanceId={data.approval.id} />
                </section>
              )}
            </aside>

            {(data.can.withdraw ||
              data.can.requestCancellation ||
              data.can.withdrawCancellation ||
              data.can.hrCancel) && (
              <StickyActionBar className="md:col-span-2">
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
                {data.can.requestCancellation && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!online}
                    onClick={() => {
                      setError(undefined)
                      setSheet('cancel')
                    }}
                  >
                    {t('detail.requestCancellation')}
                  </Button>
                )}
                {data.can.withdrawCancellation && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!online}
                    onClick={() => setSheet('withdrawCancellation')}
                  >
                    {t('detail.withdrawCancellation')}
                  </Button>
                )}
                {data.can.hrCancel && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!online}
                    onClick={() => setSheet('hrCancel')}
                  >
                    {t('manage.hrCancel.button')}
                  </Button>
                )}
              </StickyActionBar>
            )}
            <HrCancelSheet
              open={sheet === 'hrCancel'}
              onOpenChange={(next) => {
                if (!next) setSheet(undefined)
              }}
              requestId={requestId}
              employeeName={data.employee.fullName}
            />

            <ConfirmSheet
              open={sheet === 'withdraw'}
              onOpenChange={(next) => {
                if (!next) setSheet(undefined)
              }}
              title={t('detail.withdrawTitle')}
              description={t('detail.withdrawDescription', { dates: dates(data) })}
              confirmLabel={t('detail.withdraw')}
              destructive
              onConfirm={() => withdraw.mutate({ id: requestId })}
            />
            <ConfirmSheet
              open={sheet === 'withdrawCancellation'}
              onOpenChange={(next) => {
                if (!next) setSheet(undefined)
              }}
              title={t('detail.withdrawCancellation')}
              confirmLabel={t('detail.withdrawCancellation')}
              onConfirm={() =>
                data.cancellation && withdrawCancellation.mutate({ id: data.cancellation.id })
              }
            />
            <CancellationSheet
              open={sheet === 'cancel'}
              onOpenChange={(next) => {
                if (!next) setSheet(undefined)
              }}
              request={data}
              pending={cancel.isPending}
              error={error}
              onSubmit={(reason) => cancel.mutate(reason)}
            />
          </div>
        )}
      </QueryStates>
    </>
  )
}
