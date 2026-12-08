import { type FormEvent, type ReactNode, useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { PasswordInput } from '@/components/password-input'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { FormAlert, useFormAlert } from '../form-alert'
import { lockMessage } from './lock-message'

interface PasswordConfirmSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  confirmLabel: string
  destructive?: boolean
  /**
   * Ask for the current password first (OPS-05: the session signed in more than 10 minutes ago,
   * `reauthRequired`). The API asks again with `CURRENT_PASSWORD_REQUIRED` when that changed.
   */
  passwordRequired: boolean
  /** Runs the action. Password refusals and the lock are shown in the sheet; it stays open. */
  onConfirm: (currentPassword: string | undefined) => Promise<void>
  children?: ReactNode
}

/**
 * Confirms a sensitive account change (OPS-05: turning 2FA off, new recovery codes), with the
 * current password when the session is not recent: a bottom sheet on phones, a dialog from 768 px.
 */
export function PasswordConfirmSheet({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive = false,
  passwordRequired,
  onConfirm,
  children,
}: PasswordConfirmSheetProps) {
  const { t } = useTranslation()
  const formId = useId()
  const alert = useFormAlert()
  const [askPassword, setAskPassword] = useState(passwordRequired)
  const [password, setPassword] = useState('')
  const [passwordError, setPasswordError] = useState<string>()
  const [pending, setPending] = useState(false)

  // A fresh start each time it opens.
  useEffect(() => {
    if (!open) return
    setAskPassword(passwordRequired)
    setPassword('')
    setPasswordError(undefined)
    alert.clear()
  }, [open, passwordRequired, alert.clear])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    alert.clear()
    setPasswordError(undefined)
    if (askPassword && password === '') {
      setPasswordError(t('passwordConfirm.required'))
      return
    }
    setPending(true)
    try {
      await onConfirm(askPassword ? password : undefined)
    } catch (error) {
      if (isApiProblem(error) && error.code === 'CURRENT_PASSWORD_REQUIRED') {
        setAskPassword(true)
        setPasswordError(t('passwordConfirm.required'))
      } else if (isApiProblem(error) && error.code === 'CURRENT_PASSWORD_INVALID') {
        setPassword('')
        setPasswordError(t('errors.CURRENT_PASSWORD_INVALID'))
      } else if (isApiProblem(error) && error.code === 'TOO_MANY_ATTEMPTS') {
        alert.show(lockMessage(t, error.retryAfterSeconds))
      } else {
        alert.show(problemMessage(t, error))
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(next) => !pending && onOpenChange(next)}
      title={title}
      description={description}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('actions.cancel')}
          </Button>
          <Button
            type="submit"
            form={formId}
            variant={destructive ? 'destructive' : 'default'}
            disabled={pending}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={(event) => void submit(event)} className="grid gap-4">
        {alert.message && <FormAlert ref={alert.ref} message={alert.message} />}
        {children}
        {askPassword && (
          <FormField
            label={t('passwordConfirm.label')}
            description={t('passwordConfirm.hint')}
            error={passwordError}
            required
          >
            <PasswordInput
              autoComplete="current-password"
              toggleLabel={t('passwordConfirm.show')}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </FormField>
        )}
      </form>
    </ResponsiveDialog>
  )
}
