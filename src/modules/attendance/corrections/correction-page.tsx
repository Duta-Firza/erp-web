import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeftIcon, PaperclipIcon, SearchXIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getAttendanceCorrectionAttachment,
  useGetAttendanceCorrection,
  useWithdrawAttendanceCorrection,
} from '@/api/generated/endpoints/attendance/attendance'
import type { AttendanceCorrectionDetail } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useFormat } from '@/lib/format'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { ApprovalTimeline } from '@/modules/approvals/detail/approval-timeline'
import { useCan } from '@/modules/iam/permissions'
import { formatLongDay } from '../dates'
import { BeforeAfter, CorrectionStatusBadge, invalidateCorrections } from './correction-parts'

/** HR returns to the list of corrections; the requester to "Pengajuan". */
function CorrectionsBackLink() {
  const { t } = useTranslation('attendance')
  const company = useActiveCompany()
  const can = useCan()
  const code = company?.code.toLowerCase() ?? ''
  const readsAll = Boolean(company && can('attendance.record.read', company.id))
  return (
    <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
      {readsAll ? (
        <Link to="/$company/attendance/corrections" params={{ company: code }}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('corrections.backToList')}
        </Link>
      ) : (
        <Link to="/$company/requests" params={{ company: code }}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('corrections.backToRequests')}
        </Link>
      )}
    </Button>
  )
}

/** Who decided and when: approved, rejected, or applied by HR. */
function DecisionLine({ detail }: { detail: AttendanceCorrectionDetail }) {
  const { t } = useTranslation('attendance')
  const format = useFormat()
  if (!detail.decidedBy || !detail.decidedAt) return null
  const values = { name: detail.decidedBy.fullName, date: format.dateTime(detail.decidedAt) }
  const text =
    detail.origin === 'hr'
      ? t('corrections.detail.appliedBy', values)
      : detail.status === 'approved'
        ? t('corrections.detail.approvedBy', values)
        : detail.status === 'rejected'
          ? t('corrections.detail.rejectedBy', values)
          : t('corrections.detail.decidedBy', values)
  return <p className="text-sm text-muted-foreground">{text}</p>
}

/**
 * "Detail koreksi" (`/$company/attendance/corrections/$correctionId`, ATT-12): the employee and
 * the day, the status, the changes, the day before and after, the reason and the attachment, the
 * decision, and the approval timeline (APR-02). The requester withdraws while it waits.
 */
export function CorrectionDetailPage({ correctionId }: { correctionId: string }) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const queryClient = useQueryClient()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const correction = useGetAttendanceCorrection(correctionId, { query: { retry: false } })
  const [confirming, setConfirming] = useState(false)
  const withdraw = useWithdrawAttendanceCorrection({
    mutation: {
      onSuccess: async () => {
        toast.success(t('corrections.detail.withdrawn'))
        setConfirming(false)
        await invalidateCorrections(queryClient)
      },
      onError: (error) => toast.error(problemMessage(tc, error)),
    },
  })
  const notFound = isApiProblem(correction.error) && correction.error.status === 404

  if (notFound) {
    return (
      <>
        <CorrectionsBackLink />
        <PageHeader title={t('corrections.detail.title')} />
        <EmptyState icon={SearchXIcon} title={t('corrections.detail.notFound')} />
      </>
    )
  }

  const detail = correction.data
  const openAttachment = async () => {
    try {
      const link = await getAttendanceCorrectionAttachment(correctionId)
      window.open(link.url, '_blank', 'noopener')
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
  }
  const withdrawButton = detail?.can.withdraw && (
    <Button type="button" variant="outline" onClick={() => setConfirming(true)}>
      {t('corrections.detail.withdraw')}
    </Button>
  )

  return (
    <>
      <CorrectionsBackLink />
      <PageHeader
        title={t('corrections.detail.title')}
        description={
          detail
            ? t('corrections.detail.employeeDate', {
                name: detail.employee.fullName,
                date: formatLongDay(detail.date, language),
              })
            : undefined
        }
        actions={isDesktop ? withdrawButton : undefined}
      />
      <QueryStates
        query={correction}
        loading={<Skeleton className="h-72 w-full rounded-xl" aria-busy="true" />}
      >
        {detail && (
          <div className="grid min-w-0 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
            <div className="grid min-w-0 gap-6">
              <div className="grid gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <CorrectionStatusBadge status={detail.status} />
                  {detail.origin === 'hr' && (
                    <StatusBadge status="info">{t('corrections.byHr')}</StatusBadge>
                  )}
                </div>
                <p className="text-base font-medium text-pretty tabular-nums">
                  {detail.changeSummary}
                </p>
                <DecisionLine detail={detail} />
              </div>

              <section aria-labelledby="correction-days" className="grid gap-3">
                <h2 id="correction-days" className="text-base font-semibold">
                  {t('corrections.detail.days')}
                </h2>
                <BeforeAfter
                  before={detail.before}
                  after={detail.after}
                  timeZone={detail.timezone}
                />
              </section>

              <dl className="grid gap-4">
                <div className="grid gap-1">
                  <dt className="text-sm font-medium text-muted-foreground">
                    {t('corrections.detail.reason')}
                  </dt>
                  <dd className="text-sm text-pretty break-words">{detail.reason}</dd>
                </div>
                {detail.decisionNote && (
                  <div className="grid gap-1">
                    <dt className="text-sm font-medium text-muted-foreground">
                      {detail.origin === 'hr'
                        ? t('corrections.detail.hrNote')
                        : t('corrections.detail.rejectionReason')}
                    </dt>
                    <dd className="text-sm text-pretty break-words">{detail.decisionNote}</dd>
                  </div>
                )}
                {detail.attachment && (
                  <div className="grid gap-1">
                    <dt className="text-sm font-medium text-muted-foreground">
                      {t('corrections.detail.attachment')}
                    </dt>
                    <dd>
                      <Button
                        type="button"
                        variant="outline"
                        className="max-w-full"
                        onClick={() => void openAttachment()}
                      >
                        <PaperclipIcon aria-hidden="true" />
                        <span className="truncate">{detail.attachment.fileName}</span>
                        <span className="sr-only">· {t('corrections.detail.openAttachment')}</span>
                      </Button>
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {detail.approval && (
              <section aria-labelledby="correction-approval" className="grid min-w-0 gap-3">
                <h2 id="correction-approval" className="text-base font-semibold">
                  {t('corrections.detail.approval')}
                </h2>
                <ApprovalTimeline instanceId={detail.approval.id} />
              </section>
            )}
          </div>
        )}
      </QueryStates>
      {!isDesktop && withdrawButton && <StickyActionBar>{withdrawButton}</StickyActionBar>}
      {detail && (
        <ConfirmSheet
          open={confirming}
          onOpenChange={setConfirming}
          title={t('corrections.detail.withdrawTitle')}
          description={t('corrections.detail.withdrawDescription', {
            date: formatLongDay(detail.date, language),
          })}
          confirmLabel={t('corrections.detail.withdraw')}
          destructive
          onConfirm={() => withdraw.mutate({ id: correctionId })}
        />
      )}
    </>
  )
}
