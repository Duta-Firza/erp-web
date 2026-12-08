import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useRouter } from '@tanstack/react-router'
import { LinkIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { applyFieldErrors } from '@/api/field-errors'
import { useConfirmPasswordReset } from '@/api/generated/endpoints/auth/auth'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { Button } from '@/components/ui/button'
import { FormAlert, useFormAlert } from './form-alert'
import { useFragmentToken } from './fragment-token'
import { NewPasswordFields } from './new-password-fields'
import { confirmPasswordSchema, newPasswordSchema, passwordPolicyMessage } from './password-policy'
import { PublicPage } from './public-page'
import { whileEndingSession } from './session-events'

type LinkProblem = 'missing' | 'invalid'

/**
 * Reset password (IAM-02), opened from the email link `/reset-password#token=…`. The token is read
 * from the fragment and removed from the address bar before the form shows. On success every
 * session of the user has ended, so the login page opens with a notice.
 */
export function ResetPasswordPage() {
  const { t } = useTranslation('iam')
  const token = useFragmentToken()
  const [linkProblem, setLinkProblem] = useState<LinkProblem | undefined>(
    token ? undefined : 'missing',
  )

  return (
    <PublicPage
      title={t('resetPassword.title')}
      description={linkProblem ? undefined : t('resetPassword.description')}
      hero={
        linkProblem
          ? {
              pose: 'error',
              heading: t('hero.linkProblem.heading'),
              text: t('hero.linkProblem.text'),
            }
          : {
              pose: 'security',
              heading: t('hero.resetPassword.heading'),
              text: t('hero.resetPassword.text'),
            }
      }
    >
      {linkProblem || !token ? (
        <LinkProblemState problem={linkProblem ?? 'missing'} />
      ) : (
        <ResetPasswordForm token={token} onTokenInvalid={() => setLinkProblem('invalid')} />
      )}
    </PublicPage>
  )
}

/** The link is unusable: missing (page reloaded, link cut short) or invalid (expired, used). */
function LinkProblemState({ problem }: { problem: LinkProblem }) {
  const { t } = useTranslation('iam')
  return (
    <div className="grid gap-5">
      <div role="alert" className="grid gap-2 rounded-xl bg-warning/12 p-4 text-warning">
        <p className="flex items-center gap-2 font-semibold">
          <LinkIcon className="size-5 shrink-0" aria-hidden="true" />
          {problem === 'invalid'
            ? t('resetPassword.invalidTitle')
            : t('resetPassword.missingTitle')}
        </p>
        <p className="text-sm font-medium">
          {problem === 'invalid'
            ? t('resetPassword.invalidDescription')
            : t('resetPassword.missingDescription')}
        </p>
      </div>
      <div className="grid gap-2">
        <Button asChild size="lg" className="w-full">
          <Link to="/forgot-password">{t('resetPassword.requestNew')}</Link>
        </Button>
        <Button asChild variant="ghost" className="w-full">
          <Link to="/login">{t('forgotPassword.backToLogin')}</Link>
        </Button>
      </div>
    </div>
  )
}

interface ResetPasswordFormProps {
  token: string
  onTokenInvalid: () => void
}

function ResetPasswordForm({ token, onTokenInvalid }: ResetPasswordFormProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const router = useRouter()
  const queryClient = useQueryClient()
  const confirm = useConfirmPasswordReset({ mutation: { meta: { ignoreUnauthenticated: true } } })
  const alert = useFormAlert()

  const schema = useMemo(
    () =>
      z
        .object({ newPassword: newPasswordSchema(t), confirmPassword: confirmPasswordSchema(t) })
        .refine((values) => values.confirmPassword === values.newPassword, {
          error: t('newPassword.mismatch'),
          path: ['confirmPassword'],
        }),
    [t],
  )
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  })

  const onSubmit = handleSubmit(async ({ newPassword }) => {
    alert.clear()
    try {
      await confirm.mutateAsync({ data: { token, newPassword } })
    } catch (error) {
      if (isApiProblem(error) && error.code === 'TOKEN_INVALID') {
        onTokenInvalid()
        return
      }
      const policy = passwordPolicyMessage(t, error)
      if (policy) {
        setError('newPassword', { message: policy }, { shouldFocus: true })
        return
      }
      if (!applyFieldErrors(tc, error, ['newPassword'] as const, setError)) {
        alert.show(problemMessage(tc, error))
      }
      return
    }
    // Every session of the user has ended (this browser's too, if it had one).
    await whileEndingSession(async () => {
      await queryClient.cancelQueries()
      queryClient.clear()
      await router.navigate({ to: '/login', search: { notice: 'password-reset' }, replace: true })
    })
  })

  return (
    <form noValidate onSubmit={onSubmit} className="grid gap-5">
      {alert.message && <FormAlert ref={alert.ref} message={alert.message} />}
      <NewPasswordFields
        password={watch('newPassword')}
        passwordField={register('newPassword')}
        confirmField={register('confirmPassword')}
        passwordError={errors.newPassword?.message}
        confirmError={errors.confirmPassword?.message}
      />
      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? t('resetPassword.submitting') : t('resetPassword.submit')}
      </Button>
    </form>
  )
}
