import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from '@tanstack/react-router'
import { ArrowLeftIcon, MailCheckIcon } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { useRequestPasswordReset } from '@/api/generated/endpoints/auth/auth'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormAlert, useFormAlert } from './form-alert'
import { PublicPage } from './public-page'

/**
 * Forgot password (IAM-02): asks for the email and always shows the same confirmation, whether or
 * not an account exists, so the page never reveals who has one.
 */
export function ForgotPasswordPage() {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const request = useRequestPasswordReset()
  const [sentTo, setSentTo] = useState<string>()
  const alert = useFormAlert()
  const statusRef = useRef<HTMLDivElement>(null)

  const schema = useMemo(
    () =>
      z.object({
        email: z
          .string()
          .trim()
          .min(1, { error: t('login.emailRequired') })
          .pipe(z.email({ error: t('login.emailInvalid') })),
      }),
    [t],
  )
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  })

  const onSubmit = handleSubmit(async ({ email }) => {
    alert.clear()
    try {
      await request.mutateAsync({ data: { email } })
    } catch (error) {
      // The API answers 202 for every well-formed email; anything else is a real failure
      // (offline, server error), never a hint about the account.
      alert.show(problemMessage(tc, error))
      return
    }
    setSentTo(email)
    requestAnimationFrame(() => statusRef.current?.focus())
  })

  return (
    <PublicPage
      title={t('forgotPassword.title')}
      description={sentTo ? undefined : t('forgotPassword.description')}
      hero={{
        pose: 'notification',
        heading: t('hero.forgotPassword.heading'),
        text: t('hero.forgotPassword.text'),
      }}
    >
      {sentTo ? (
        <div className="grid gap-5">
          <div
            ref={statusRef}
            role="status"
            tabIndex={-1}
            className="grid gap-2 rounded-xl bg-success/12 p-4 text-success outline-none"
          >
            <p className="flex items-center gap-2 font-semibold">
              <MailCheckIcon className="size-5 shrink-0" aria-hidden="true" />
              {t('forgotPassword.sentTitle')}
            </p>
            <p className="text-sm font-medium break-words">
              {t('forgotPassword.sentDescription', { email: sentTo })}
            </p>
          </div>
          <p className="text-sm text-muted-foreground">{t('forgotPassword.sentHint')}</p>
          <div className="grid gap-2">
            <Button asChild size="lg" className="w-full">
              <Link to="/login">{t('forgotPassword.backToLogin')}</Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => {
                setSentTo(undefined)
                requestAnimationFrame(() => setFocus('email'))
              }}
            >
              {t('forgotPassword.tryAgain')}
            </Button>
          </div>
        </div>
      ) : (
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
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? t('forgotPassword.submitting') : t('forgotPassword.submit')}
          </Button>
          <Button variant="ghost" className="w-full" asChild>
            <Link to="/login">
              <ArrowLeftIcon aria-hidden="true" />
              {t('forgotPassword.backToLogin')}
            </Link>
          </Button>
        </form>
      )}
    </PublicPage>
  )
}
