import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  useApproveApproval,
  useRejectApproval,
} from '@/api/generated/endpoints/approvals/approvals'
import { isApiProblem } from '@/api/problem'
import { invalidateApprovals } from '../use-approvals-summary'
import { decisionErrorMessage } from './decision-error'
import { DecisionSheet } from './decision-sheet'

/** The request a decision sheet acts on. */
export interface DecisionTarget {
  id: string
  /** The step the decision names, so it never lands on a later step by accident. */
  step: number
  summary: string
  mode: 'approve' | 'reject'
}

/**
 * Approving and rejecting from any screen (APR-02): the sheet, the calls, the toasts, and the
 * refresh of every approvals list and count. A decision someone else made first keeps the sheet
 * open with who decided and when, and refreshes the lists.
 */
export function useDecision({ onDecided }: { onDecided?: (id: string) => void } = {}) {
  const { t, i18n } = useTranslation('approvals')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const [target, setTarget] = useState<DecisionTarget>()
  const [error, setError] = useState<string>()

  const succeeded = async (message: string) => {
    const id = target?.id
    setTarget(undefined)
    setError(undefined)
    toast.success(message)
    await invalidateApprovals(queryClient)
    if (id) onDecided?.(id)
  }
  const failed = async (failure: unknown) => {
    setError(decisionErrorMessage(t, tc, failure, i18n.resolvedLanguage ?? 'id'))
    if (isApiProblem(failure) && failure.status === 409) await invalidateApprovals(queryClient)
  }
  const approve = useApproveApproval({
    mutation: { onSuccess: () => succeeded(t('decision.approved')), onError: failed },
  })
  const reject = useRejectApproval({
    mutation: { onSuccess: () => succeeded(t('decision.rejected')), onError: failed },
  })

  const sheet = (
    <DecisionSheet
      open={target !== undefined}
      onOpenChange={(next) => {
        if (!next) setTarget(undefined)
      }}
      mode={target?.mode ?? 'approve'}
      summary={target?.summary ?? ''}
      pending={approve.isPending || reject.isPending}
      error={error}
      onSubmit={(text) => {
        if (!target) return
        if (target.mode === 'reject') {
          reject.mutate({ id: target.id, data: { step: target.step, reason: text ?? '' } })
        } else {
          approve.mutate({
            id: target.id,
            data: { step: target.step, ...(text && { note: text }) },
          })
        }
      }}
    />
  )

  return {
    sheet,
    open: (next: DecisionTarget) => {
      setError(undefined)
      setTarget(next)
    },
  }
}
