import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { CircleSlashIcon, InfoIcon, UserRoundXIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { previewApprovalFlow } from '@/api/generated/endpoints/approvals/approvals'
import type { ApprovalFlowPreviewStepsItem, ApprovalRequestType } from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { Avatar } from '@/components/avatar'
import { Skeleton } from '@/components/ui/skeleton'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { cn } from '@/lib/utils'
import { EmployeePickerField, type PickedEmployee } from '@/modules/people/employee-picker'
import type { DraftStep } from './step-sheet'

interface FlowPreviewProps {
  requestType: ApprovalRequestType
  steps: readonly DraftStep[]
  skipRepeatedApprover: boolean
  className?: string
}

/** The note under a step: why it fell back or was skipped. */
function stepNote(
  t: ReturnType<typeof useTranslation<'approvals'>>['t'],
  step: ApprovalFlowPreviewStepsItem,
): string | undefined {
  if (step.outcome === 'skip') {
    return step.skipReason === 'self' || step.skipReason === 'already_approved'
      ? t(`preview.notes.${step.skipReason}`)
      : t('preview.skipped')
  }
  if (step.outcome === 'needs_assignment') return t('preview.needsAssignment')
  if (step.source === 'fallback_hr_admin' || step.source === 'fallback_company_admin') {
    return t(`preview.notes.${step.source}`)
  }
  return undefined
}

/**
 * "Coba alur" (APR-01): who would approve an employee's request today with the steps on screen,
 * saved or not, with notes such as "Dialihkan ke HR Admin karena tidak ada atasan". Nothing is
 * stored.
 */
export function FlowPreview({
  requestType,
  steps,
  skipRepeatedApprover,
  className,
}: FlowPreviewProps) {
  const { t } = useTranslation('approvals')
  const { t: tc } = useTranslation()
  const titleId = useId()
  const [employee, setEmployee] = useState<PickedEmployee | null>(null)
  const body = useDebouncedValue({
    employeeId: employee?.id ?? '',
    steps: steps.map((step) => ({ resolver: step.resolver })),
    skipRepeatedApprover,
  })
  const preview = useQuery({
    queryKey: ['approval-flow-preview', requestType, body],
    queryFn: ({ signal }) => previewApprovalFlow(requestType, body, { signal }),
    enabled: body.employeeId !== '' && body.steps.length > 0,
    placeholderData: keepPreviousData,
    retry: false,
  })

  return (
    <section
      aria-labelledby={titleId}
      className={cn('grid min-w-0 content-start gap-4 rounded-xl border bg-card p-4', className)}
    >
      <div className="space-y-1">
        <h2 id={titleId} className="text-base font-semibold">
          {t('preview.title')}
        </h2>
        <p className="text-sm text-pretty text-muted-foreground">{t('preview.description')}</p>
      </div>
      <EmployeePickerField label={t('preview.employee')} value={employee} onChange={setEmployee} />
      {!employee ? (
        <p className="text-sm text-muted-foreground">{t('preview.empty')}</p>
      ) : preview.isPending ? (
        <Skeleton className="h-24 w-full" aria-busy="true" />
      ) : preview.error ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {problemMessage(tc, preview.error)}
        </p>
      ) : (
        <ol className="grid gap-3" aria-live="polite">
          {(preview.data?.steps ?? []).map((step) => {
            const note = stepNote(t, step)
            return (
              <li key={step.step} className="grid gap-2 rounded-lg bg-muted/60 p-3">
                <p className="text-sm font-semibold">
                  {t('preview.stepTitle', { number: step.step })}
                </p>
                {step.outcome === 'approvers' && (
                  <ul className="grid gap-2">
                    {step.approvers.map((approver) => (
                      <li key={approver.userId} className="flex items-center gap-2 text-sm">
                        <Avatar
                          name={approver.fullName}
                          src={approver.avatarUrl}
                          size="sm"
                          decorative
                        />
                        <span className="min-w-0 truncate">{approver.fullName}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {note && (
                  <p className="flex items-start gap-2 text-sm text-muted-foreground">
                    {step.outcome === 'skip' ? (
                      <CircleSlashIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    ) : step.outcome === 'needs_assignment' ? (
                      <UserRoundXIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    )}
                    {note}
                  </p>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
