import { useQueryClient } from '@tanstack/react-query'
import { CircleCheckIcon, CircleXIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBulkApproveApprovals } from '@/api/generated/endpoints/approvals/approvals'
import type { ApprovalListItem, BulkApproveResult } from '@/api/generated/model'
import { codeMessage, problemMessage } from '@/api/problem-message'
import { BiloSuccess } from '@/components/bilo/bilo-success'
import { FormField } from '@/components/form-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { REASON_MAX } from '../detail/decision-sheet'
import { invalidateApprovals } from '../use-approvals-summary'

/** The most requests one bulk approval takes (APR-02). */
export const BULK_MAX = 50

interface BulkApproveDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  items: readonly ApprovalListItem[]
  /** Called once the results are in, to clear the selection. */
  onDone: () => void
}

/**
 * The bulk approval summary: BILO celebrates when every request was approved (BRD-01); otherwise
 * "8 disetujui, 2 gagal" and each failure with its reason.
 */
export function BulkResults({
  result,
  items,
}: {
  result: BulkApproveResult
  items: readonly ApprovalListItem[]
}) {
  const { t } = useTranslation('approvals')
  const { t: tc } = useTranslation()
  const failed = result.results.filter((entry) => entry.result === 'failed')
  const approved = result.results.length - failed.length
  const titleOf = (id: string) => {
    const item = items.find((candidate) => candidate.id === id)
    return item ? `${item.requester.fullName} · ${item.card.title}` : id
  }
  if (failed.length === 0) {
    return (
      <div role="status">
        <BiloSuccess
          className="py-4"
          title={t('bulk.allApprovedTitle')}
          description={t('bulk.allApproved', { count: approved })}
        />
      </div>
    )
  }
  return (
    <div className="grid gap-3">
      <p className="flex items-center gap-2 font-medium" role="status">
        <CircleCheckIcon className="size-5 text-success" aria-hidden="true" />
        {t('bulk.summary', { approved, failed: failed.length })}
      </p>
      {failed.length > 0 && (
        <ul className="grid gap-2">
          {failed.map((entry) => (
            <li key={entry.id} className="flex items-start gap-2 text-sm">
              <CircleXIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
              <span>
                <span className="font-medium">{titleOf(entry.id)}</span>
                <span className="block text-muted-foreground">
                  {entry.detail ?? codeMessage(tc, entry.code)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Bulk approval on desktop (APR-02): one confirmation with an optional shared note for up to 50
 * requests. Each is approved in its own transaction, and the summary lists which failed and why.
 * There is no bulk rejection.
 */
export function BulkApproveDialog({ open, onOpenChange, items, onDone }: BulkApproveDialogProps) {
  const { t } = useTranslation('approvals')
  const { t: tc } = useTranslation()
  const formId = useId()
  const queryClient = useQueryClient()
  const [note, setNote] = useState('')
  const [result, setResult] = useState<BulkApproveResult>()
  const [error, setError] = useState<string>()
  // The requests sent, kept for the summary: the selection clears once the results are in.
  const [sent, setSent] = useState<readonly ApprovalListItem[]>([])
  const bulk = useBulkApproveApprovals({
    mutation: {
      onSuccess: async (answer) => {
        setResult(answer)
        onDone()
        await invalidateApprovals(queryClient)
      },
      onError: (failure) => setError(problemMessage(tc, failure)),
    },
  })
  useEffect(() => {
    if (open) {
      setNote('')
      setResult(undefined)
      setError(undefined)
    }
  }, [open])

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={result ? t('bulk.resultTitle') : t('bulk.title', { count: items.length })}
      footer={
        result ? (
          <Button type="button" onClick={() => onOpenChange(false)}>
            {tc('actions.close')}
          </Button>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {tc('actions.cancel')}
            </Button>
            <Button type="submit" form={formId} disabled={bulk.isPending || items.length === 0}>
              {t('bulk.submit')}
            </Button>
          </>
        )
      }
    >
      {result ? (
        <BulkResults result={result} items={sent} />
      ) : (
        <form
          id={formId}
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            setSent(items.slice(0, BULK_MAX))
            bulk.mutate({
              data: {
                items: items
                  .slice(0, BULK_MAX)
                  .map((item) => ({ id: item.id, step: item.step ?? 1 })),
                ...(note.trim() && { note: note.trim() }),
              },
            })
          }}
        >
          <p className="text-sm text-muted-foreground">
            {t('bulk.description', { count: items.length })}
          </p>
          <FormField label={t('decision.note')} description={t('bulk.noteHint')}>
            <Textarea
              value={note}
              rows={3}
              maxLength={REASON_MAX}
              onChange={(event) => setNote(event.target.value)}
            />
          </FormField>
          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}
        </form>
      )}
    </ResponsiveDialog>
  )
}
