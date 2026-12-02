import { zodResolver } from '@hookform/resolvers/zod'
import { CircleAlertIcon } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { useLogin } from '@/api/generated/endpoints/auth/auth'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { PasswordInput } from '@/components/password-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { currentLanguage } from '@/i18n'

interface LoginFormProps {
  /** Called after the API accepted the credentials and set the session cookie. */
  onSignedIn: () => Promise<void> | void
}

/** Email and password sign-in (IAM-01). */
export function LoginForm({ onSignedIn }: LoginFormProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const [formError, setFormError] = useState<string>()
  const errorRef = useRef<HTMLDivElement>(null)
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
    defaultValues: { email: '', password: '' },
  })

  const showFormError = (message: string) => {
    setFormError(message)
    // Move focus to the message so screen-reader users hear it right away.
    requestAnimationFrame(() => errorRef.current?.focus())
  }

  const onSubmit = handleSubmit(async (values) => {
    setFormError(undefined)
    try {
      await login.mutateAsync({ data: values })
    } catch (error) {
      if (isApiProblem(error) && error.code === 'INVALID_CREDENTIALS') {
        resetField('password')
        setFocus('password')
        setFormError(problemMessage(tc, error))
        return
      }
      if (isApiProblem(error) && error.code === 'TOO_MANY_ATTEMPTS' && error.retryAfterSeconds) {
        const until = new Date(Date.now() + error.retryAfterSeconds * 1000)
        const time = new Intl.DateTimeFormat(currentLanguage(), {
          hour: '2-digit',
          minute: '2-digit',
        }).format(until)
        showFormError(t('login.tooManyAttemptsUntil', { time }))
        return
      }
      showFormError(problemMessage(tc, error))
      return
    }
    await onSignedIn()
  })

  return (
    <form noValidate onSubmit={onSubmit} className="grid gap-5">
      {formError && (
        <div
          ref={errorRef}
          role="alert"
          tabIndex={-1}
          className="flex items-start gap-2 rounded-lg bg-destructive/12 px-3 py-2.5 text-sm font-medium text-destructive outline-none"
        >
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}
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
