import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { hrCancelLeaveRequest } from '@/api/generated/endpoints/leave/leave'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { invalidateApprovals } from '@/modules/approvals/use-approvals-summary'
import { invalidateLeave } from './adjust-sheet'

const REASON_MIN = 5
const REASON_MAX = 500

interface HrCancelSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  requestId: string
  employeeName: string
}

/**
 * "Batalkan cuti" by HR (LEV-08, `leave.request.manage`): a pending request is cancelled through
 * the approval engine, an approved one directly with its days back in the balance. A reason of
 * 5 to 500 characters; the employee is told.
 */
export function HrCancelSheet({ open, onOpenChange, requestId, employeeName }: HrCancelSheetProps) {
  const { t } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const formId = useId()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setReason('')
      setError(undefined)
    }
  }, [open])

  const save = async () => {
    if (reason.trim().length < REASON_MIN) {
      setError(t('manage.hrCancel.reasonTooShort', { min: REASON_MIN }))
      return
    }
    setSaving(true)
    try {
      await hrCancelLeaveRequest(requestId, { reason: reason.trim() })
      toast.success(t('manage.hrCancel.done'))
      onOpenChange(false)
      await Promise.all([invalidateLeave(queryClient), invalidateApprovals(queryClient)])
    } catch (failure) {
      toast.error(problemMessage(tc, failure))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('manage.hrCancel.title')}
      description={t('manage.hrCancel.description', { name: employeeName })}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" form={formId} variant="destructive" disabled={saving}>
            {saving ? tc('actions.saving') : t('manage.hrCancel.confirm')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <FormField label={t('manage.hrCancel.reason')} error={error} required>
          <Textarea
            rows={3}
            maxLength={REASON_MAX}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value)
              setError(undefined)
            }}
          />
        </FormField>
      </form>
    </ResponsiveDialog>
  )
}
