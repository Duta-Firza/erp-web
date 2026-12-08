import { type FormEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useVerifyMfa } from '@/api/generated/endpoints/auth/auth'
import type { LoginMfaRequired, MfaVerifyResponse } from '@/api/generated/model'
import { isApiProblem, problemNumber } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { OTP_LENGTH, OtpInput } from '@/components/otp-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormAlert, useFormAlert } from '../form-alert'
import { lockMessage } from './lock-message'

export type MfaLoginMode = 'totp' | 'recovery'

interface MfaLoginStepProps {
  challenge: LoginMfaRequired
  mode: MfaLoginMode
  onModeChange: (mode: MfaLoginMode) => void
  /** The session exists now (OPS-05). */
  onVerified: (response: MfaVerifyResponse) => Promise<void> | void
  /** The challenge ended (expired, or 5 wrong codes): back to the password. */
  onExpired: () => void
  /** "Kembali": back to the password step. */
  onBack: () => void
}

/**
 * The second sign-in step (OPS-05): the 6-digit code from the authenticator app, sent as soon as it
 * is complete, or a recovery code. The challenge is the `erp_mfa` cookie the password step set, so
 * nothing about it is kept in the page.
 */
export function MfaLoginStep({
  challenge,
  mode,
  onModeChange,
  onVerified,
  onExpired,
  onBack,
}: MfaLoginStepProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const verify = useVerifyMfa()
  const alert = useFormAlert()
  const [code, setCode] = useState('')
  const [recoveryCode, setRecoveryCode] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const inputRef = useRef<HTMLInputElement>(null)
  const canUseRecovery = challenge.methods.includes('recovery_code')

  const send = async (value: string) => {
    if (verify.isPending) return
    alert.clear()
    setFieldError(undefined)
    if (mode === 'totp' && value.length !== OTP_LENGTH) {
      setFieldError(t('mfa.login.codeRequired'))
      inputRef.current?.focus()
      return
    }
    if (mode === 'recovery' && value.trim() === '') {
      setFieldError(t('mfa.login.recoveryRequired'))
      inputRef.current?.focus()
      return
    }
    let response: MfaVerifyResponse
    try {
      response = await verify.mutateAsync({
        data: mode === 'totp' ? { code: value } : { recoveryCode: value.trim() },
      })
    } catch (error) {
      if (isApiProblem(error) && error.code === 'MFA_CODE_INVALID') {
        const count = problemNumber(error, 'attemptsLeft')
        setCode('')
        setRecoveryCode('')
        setFieldError(
          mode === 'totp'
            ? t('mfa.login.codeInvalid', { count })
            : t('mfa.login.recoveryInvalid', { count }),
        )
        inputRef.current?.focus()
        return
      }
      if (isApiProblem(error) && error.code === 'MFA_CHALLENGE_INVALID') {
        onExpired()
        return
      }
      if (isApiProblem(error) && error.code === 'TOO_MANY_ATTEMPTS') {
        alert.show(lockMessage(tc, error.retryAfterSeconds))
        return
      }
      alert.show(problemMessage(tc, error))
      return
    }
    await onVerified(response)
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    void send(mode === 'totp' ? code : recoveryCode)
  }

  const switchMode = (next: MfaLoginMode) => {
    alert.clear()
    setFieldError(undefined)
    onModeChange(next)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  return (
    <form noValidate onSubmit={onSubmit} className="grid gap-5">
      {alert.message && <FormAlert ref={alert.ref} message={alert.message} />}
      {mode === 'totp' ? (
        <FormField label={t('mfa.login.code')} error={fieldError} required>
          <OtpInput
            ref={inputRef}
            // The step opens for this field only: focus it, so the code can be typed at once.
            autoFocus
            value={code}
            onValueChange={setCode}
            onComplete={(complete) => void send(complete)}
          />
        </FormField>
      ) : (
        <FormField label={t('mfa.login.recoveryCode')} error={fieldError} required>
          <Input
            ref={inputRef}
            autoFocus
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            maxLength={14}
            placeholder="XXXXX-XXXXX"
            className="font-mono tracking-wider"
            value={recoveryCode}
            onChange={(event) => setRecoveryCode(event.target.value)}
          />
        </FormField>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={verify.isPending}>
        {verify.isPending ? t('mfa.login.submitting') : t('mfa.login.submit')}
      </Button>
      <div className="flex flex-col items-center gap-1">
        {canUseRecovery && (
          <Button
            type="button"
            variant="link"
            onClick={() => switchMode(mode === 'totp' ? 'recovery' : 'totp')}
          >
            {mode === 'totp' ? t('mfa.login.useRecovery') : t('mfa.login.useApp')}
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={onBack}>
          {t('mfa.login.back')}
        </Button>
      </div>
    </form>
  )
}
