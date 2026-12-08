import { zodResolver } from '@hookform/resolvers/zod'
import { useCanGoBack, useRouter } from '@tanstack/react-router'
import { ShieldCheckIcon } from 'lucide-react'
import { useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyFieldErrors } from '@/api/field-errors'
import { useChangeMyPassword } from '@/api/generated/endpoints/me/me'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { PasswordInput } from '@/components/password-input'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { currentLanguage } from '@/i18n'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { pageHelp } from '@/modules/help/content/page-help'
import { AccountBackLink } from '@/modules/people/account/account-layout'
import { FormAlert, useFormAlert } from './form-alert'
import { NewPasswordFields, UsernameHint } from './new-password-fields'
import { confirmPasswordSchema, newPasswordSchema, passwordPolicyMessage } from './password-policy'
import { useMe } from './session'

const FORM_ID = 'change-password-form'

/**
 * Change password (IAM-02) for the signed-in user: the current password, then the new one twice.
 * The API keeps this session and ends every other one. A section of the account area (PPL-05): a
 * full-screen form with a sticky Save on mobile; Save in the header on desktop.
 */
export function ChangePasswordPage() {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const me = useMe()
  const email = me?.user.email ?? ''
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const change = useChangeMyPassword()
  const alert = useFormAlert()

  const schema = useMemo(
    () =>
      z
        .object({
          currentPassword: z.string().min(1, { error: t('changePassword.currentRequired') }),
          newPassword: newPasswordSchema(t, email),
          confirmPassword: confirmPasswordSchema(t),
        })
        .refine((values) => values.confirmPassword === values.newPassword, {
          error: t('newPassword.mismatch'),
          path: ['confirmPassword'],
        }),
    [t, email],
  )
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })

  const goBack = () => {
    if (canGoBack) router.history.back()
    else void router.navigate({ to: '/account' })
  }

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    alert.clear()
    try {
      await change.mutateAsync({ data: { currentPassword, newPassword } })
    } catch (error) {
      if (isApiProblem(error) && error.code === 'CURRENT_PASSWORD_INVALID') {
        setError('currentPassword', { message: tc('errors.CURRENT_PASSWORD_INVALID') })
        setFocus('currentPassword')
        return
      }
      if (isApiProblem(error) && error.code === 'TOO_MANY_ATTEMPTS') {
        // After 5 wrong current passwords, changes are locked for a while (erp-api #24).
        const until = error.retryAfterSeconds
          ? new Intl.DateTimeFormat(currentLanguage(), {
              hour: '2-digit',
              minute: '2-digit',
            }).format(new Date(Date.now() + error.retryAfterSeconds * 1000))
          : undefined
        alert.show(
          until
            ? t('changePassword.tooManyAttemptsUntil', { time: until })
            : t('changePassword.tooManyAttempts'),
        )
        return
      }
      const policy = passwordPolicyMessage(t, error)
      if (policy) {
        setError('newPassword', { message: policy }, { shouldFocus: true })
        return
      }
      const fields = ['currentPassword', 'newPassword'] as const
      if (!applyFieldErrors(tc, error, fields, setError)) alert.show(problemMessage(tc, error))
      return
    }
    reset()
    toast.success(t('changePassword.saved'))
    goBack()
  })

  const saveButton = (
    <Button type="submit" form={FORM_ID} disabled={isSubmitting}>
      {isSubmitting ? tc('actions.saving') : tc('actions.save')}
    </Button>
  )

  return (
    <>
      <AccountBackLink />
      <PageHeader
        help={pageHelp.password}
        title={t('changePassword.title')}
        description={t('changePassword.description')}
        actions={isDesktop ? saveButton : undefined}
      />
      <form id={FORM_ID} noValidate onSubmit={onSubmit} className="grid max-w-2xl gap-6">
        {email && <UsernameHint email={email} />}
        {alert.message && <FormAlert ref={alert.ref} message={alert.message} />}
        <Card>
          <CardContent className="grid gap-5">
            <FormField
              label={t('changePassword.current')}
              error={errors.currentPassword?.message}
              required
            >
              <PasswordInput
                autoComplete="current-password"
                toggleLabel={t('changePassword.showCurrent')}
                {...register('currentPassword')}
              />
            </FormField>
            <NewPasswordFields
              password={watch('newPassword')}
              email={email}
              passwordField={register('newPassword')}
              confirmField={register('confirmPassword')}
              passwordError={errors.newPassword?.message}
              confirmError={errors.confirmPassword?.message}
            />
          </CardContent>
        </Card>
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <ShieldCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('changePassword.sessionsHint')}
        </p>
        {!isDesktop && <StickyActionBar>{saveButton}</StickyActionBar>}
      </form>
    </>
  )
}
