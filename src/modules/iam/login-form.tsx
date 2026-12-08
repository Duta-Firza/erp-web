import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { useLogin } from '@/api/generated/endpoints/auth/auth'
import type { LoginMfaRequired, LoginResponse } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { PasswordInput } from '@/components/password-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { currentLanguage } from '@/i18n'
import { FormAlert, useFormAlert } from './form-alert'

interface LoginFormProps {
  /** Called after the API accepted the credentials and set the session cookie. */
  onSignedIn: () => Promise<void> | void
  /**
   * The password was right and the account has 2FA (OPS-05): no session yet, the second step
   * follows. The email is kept for "Kembali".
   */
  onMfaRequired: (challenge: LoginMfaRequired, email: string) => void
  /** The email to start with, when coming back from the second step. */
  defaultEmail?: string
}

/** Email and password sign-in (IAM-01). */
export function LoginForm({ onSignedIn, onMfaRequired, defaultEmail = '' }: LoginFormProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const alert = useFormAlert()
  const login = useLogin()

  const schema = useMemo(
    () =>
      z.object({
        email: z
          .string()
          .trim()
          .min(1, { error: t('login.emailRequired') })
          .pipe(z.email({ error: t('login.emailInvalid') })),
        password: z.string().min(1, { error: t('login.passwordRequired') }),
      }),
    [t],
  )

  const {
    register,
    handleSubmit,
    resetField,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: defaultEmail, password: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    alert.clear()
    let response: LoginResponse
    try {
      response = await login.mutateAsync({ data: values })
    } catch (error) {
      if (isApiProblem(error) && error.code === 'INVALID_CREDENTIALS') {
        resetField('password')
        setFocus('password')
        alert.show(problemMessage(tc, error), { focus: false })
        return
      }
      if (isApiProblem(error) && error.code === 'TOO_MANY_ATTEMPTS' && error.retryAfterSeconds) {
        const until = new Date(Date.now() + error.retryAfterSeconds * 1000)
        const time = new Intl.DateTimeFormat(currentLanguage(), {
          hour: '2-digit',
          minute: '2-digit',
        }).format(until)
        alert.show(t('login.tooManyAttemptsUntil', { time }))
        return
      }
      alert.show(problemMessage(tc, error))
      return
    }
    if (response.status === 'mfa_required') {
      onMfaRequired(response, values.email)
      return
    }
    await onSignedIn()
  })

  return (
    <form noValidate onSubmit={onSubmit} className="grid gap-5">
      {alert.message && <FormAlert ref={alert.ref} message={alert.message} />}
      <FormField label={t('login.email')} error={errors.email?.message} required>
        <Input
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          {...register('email')}
        />
      </FormField>
      <FormField label={t('login.password')} error={errors.password?.message} required>
        <PasswordInput
          autoComplete="current-password"
          toggleLabel={t('login.showPassword')}
          {...register('password')}
        />
      </FormField>
      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? t('login.submitting') : t('login.submit')}
      </Button>
    </form>
  )
}
