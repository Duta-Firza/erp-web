import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FormField } from '@/components/form-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useOnlineStatus } from '@/lib/use-online-status'

export const REASON_MIN = 5
export const REASON_MAX = 500

interface DecisionSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** `approve` takes an optional note; `reject` requires a reason of 5–500 characters. */
  mode: 'approve' | 'reject'
  /** What is being decided, for example "Cuti tahunan · Budi Santoso · 10–12 Des 2026". */
  summary: string
  pending: boolean
  /** A message from a refused decision, for example who decided first. */
  error?: string
  onSubmit: (text: string | undefined) => void
}

/**
 * The decision sheets (APR-02): "Setujui" with an optional note, or "Tolak" with a required reason
 * and a counter. Bottom sheets on phones, dialogs from 768 px. Decisions need the server's answer,
 * so they are never queued offline.
 */
export function DecisionSheet({
  open,
  onOpenChange,
  mode,
  summary,
  pending,
  error,
  onSubmit,
}: DecisionSheetProps) {
  const { t } = useTranslation('approvals')
  const { t: tc } = useTranslation()
  const formId = useId()
  const online = useOnlineStatus()
  const [text, setText] = useState('')
  useEffect(() => {
    if (open) setText('')
  }, [open])
  const length = text.trim().length
  const valid = mode === 'approve' || (length >= REASON_MIN && length <= REASON_MAX)

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={mode === 'approve' ? t('decision.approveTitle') : t('decision.rejectTitle')}
      description={summary}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button
            type="submit"
            form={formId}
            variant={mode === 'reject' ? 'destructive' : 'default'}
            disabled={!valid || pending || !online}
          >
            {mode === 'approve' ? t('decision.approve') : t('decision.reject')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (valid) onSubmit(text.trim() || undefined)
        }}
      >
        <FormField
          label={mode === 'approve' ? t('decision.note') : t('decision.reason')}
          description={t('decision.counter', { count: length, max: REASON_MAX })}
          required={mode === 'reject'}
        >
          <Textarea
            value={text}
            maxLength={REASON_MAX}
            rows={3}
            onChange={(event) => setText(event.target.value)}
          />
        </FormField>
        {mode === 'reject' && length > 0 && length < REASON_MIN && (
          <p className="text-sm text-muted-foreground">{t('decision.reasonTooShort')}</p>
        )}
        {!online && <p className="text-sm font-medium text-warning">{t('decision.offline')}</p>}
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
      </form>
    </ResponsiveDialog>
  )
}
