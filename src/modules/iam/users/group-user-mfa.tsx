import { CircleCheckIcon, CircleDashedIcon, ShieldAlertIcon } from 'lucide-react'
import { type FormEvent, useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useResetGroupUserMfa } from '@/api/generated/endpoints/group/group'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { FormAlert, useFormAlert } from '../form-alert'

/** A user's 2FA state as the group sees it (OPS-05). */
export type GroupUserMfaState = 'enabled' | 'required_missing' | 'off'

/** "Aktif", "Wajib, belum diatur" or "Belum diatur", with colour, icon and words. */
export function MfaStateBadge({ state }: { state: GroupUserMfaState }) {
  const { t } = useTranslation('iam')
  if (state === 'enabled') {
    return (
      <StatusBadge status="success" icon={CircleCheckIcon}>
        {t('groupUsers.mfa.enabled')}
      </StatusBadge>
    )
  }
  if (state === 'required_missing') {
    return (
      <StatusBadge status="warning" icon={ShieldAlertIcon}>
        {t('groupUsers.mfa.requiredMissing')}
      </StatusBadge>
    )
  }
  return (
    <StatusBadge status="neutral" icon={CircleDashedIcon}>
      {t('groupUsers.mfa.off')}
    </StatusBadge>
  )
}

const REASON_MIN = 5
const REASON_MAX = 500

interface ResetMfaSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  userId: string
  name: string
  /** After a reset: refresh the user. */
  onReset: () => Promise<unknown>
}

/**
 * "Reset 2FA" (OPS-05, `iam.user_mfa.reset`): deletes the user's secret and recovery codes and ends
 * all their sessions, with a reason of 5 to 500 characters for the audit log. A bottom sheet on
 * phones, a dialog from 768 px.
 */
export function ResetMfaSheet({ open, onOpenChange, userId, name, onReset }: ResetMfaSheetProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const formId = useId()
  const counterId = useId()
  const alert = useFormAlert()
  const reset = useResetGroupUserMfa()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string>()

  useEffect(() => {
    if (!open) return
    setReason('')
    setError(undefined)
    alert.clear()
  }, [open, alert.clear])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    alert.clear()
    const trimmed = reason.trim()
    if (trimmed.length < REASON_MIN) {
      setError(t('groupUsers.mfa.reasonTooShort'))
      return
    }
    try {
      await reset.mutateAsync({ id: userId, data: { reason: trimmed } })
    } catch (problem) {
      if (isApiProblem(problem) && problem.code === 'CANNOT_RESET_OWN_MFA') {
        alert.show(tc('errors.CANNOT_RESET_OWN_MFA'))
      } else {
        alert.show(problemMessage(tc, problem))
      }
      return
    }
    onOpenChange(false)
    toast.success(t('groupUsers.mfa.resetDone', { name }))
    await onReset()
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(next) => !reset.isPending && onOpenChange(next)}
      title={t('groupUsers.mfa.resetTitle', { name })}
      description={t('groupUsers.mfa.resetDescription')}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" form={formId} variant="destructive" disabled={reset.isPending}>
            {t('groupUsers.mfa.resetConfirm')}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={(event) => void submit(event)} className="grid gap-4">
        {alert.message && <FormAlert ref={alert.ref} message={alert.message} />}
        <FormField
          label={t('groupUsers.mfa.reason')}
          description={t('groupUsers.mfa.reasonHint')}
          describedBy={counterId}
          error={error}
          required
        >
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
        <p id={counterId} className="-mt-2 text-right text-xs text-muted-foreground tabular-nums">
          {t('groupUsers.mfa.reasonCount', { count: reason.length })}
        </p>
      </form>
    </ResponsiveDialog>
  )
}
