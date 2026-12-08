import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useRouter } from '@tanstack/react-router'
import { MailXIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import {
  checkActivation,
  getCheckActivationUrl,
  useActivateAccount,
} from '@/api/generated/endpoints/auth/auth'
import type { ActivationCheck } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { ErrorState } from '@/components/error-state'
import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { FormAlert, useFormAlert } from './form-alert'
import { useFragmentToken } from './fragment-token'
import { NewPasswordFields } from './new-password-fields'
import { confirmPasswordSchema, newPasswordSchema, passwordPolicyMessage } from './password-policy'
import { PublicPage } from './public-page'
import { loadSession } from './session'
import { whileEndingSession } from './session-events'

function isTokenInvalid(error: unknown): boolean {
  return isApiProblem(error) && error.code === 'TOKEN_INVALID'
}

/**
 * Activate an account from an invitation (IAM-03), opened from `/activate#token=…`. The token is
 * read from the fragment and cleared before the page paints, then checked
 * (`POST /auth/activation/check` answers only the email and the company name). The person sets a
 * password and is signed in by the API, so the app refreshes `/me` and opens the company.
 */
export function ActivatePage() {
  const { t } = useTranslation('iam')
  const token = useFragmentToken()
  const [invalid, setInvalid] = useState(false)
  const check = useQuery({
    // The token is not part of the key (keys show up in dev tools); it never leaves this page.
    queryKey: [getCheckActivationUrl()],
    queryFn: ({ signal }) => checkActivation({ token: token ?? '' }, { signal }),
    enabled: token !== null,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  })

  const unusable = token === null || invalid || isTokenInvalid(check.error)
  const details = unusable ? undefined : check.data

  return (
    <PublicPage
      title={t('activate.title')}
      description={
        details ? t('activate.description', { company: details.companyName }) : undefined
      }
      hero={
        unusable
          ? {
              pose: 'error',
              heading: t('hero.invitationProblem.heading'),
              text: t('hero.invitationProblem.text'),
            }
          : {
              pose: 'welcome',
              heading: t('hero.activate.heading'),
              text: t('hero.activate.text'),
            }
      }
    >
      {unusable ? (
        <InvalidInvitation missing={token === null} />
      ) : details && token ? (
        <ActivateForm token={token} details={details} onTokenInvalid={() => setInvalid(true)} />
      ) : check.isError ? (
        <CheckFailed error={check.error} onRetry={() => void check.refetch()} />
      ) : (
        <div className="grid gap-5" aria-busy="true">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      )}
    </PublicPage>
  )
}

function CheckFailed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t: tc } = useTranslation()
  // The page's hero already shows BILO: the compact form avoids a second one.
  return <ErrorState compact description={problemMessage(tc, error)} onRetry={onRetry} />
}

/** The invitation cannot be used: ask HR for a new one, or sign in if already activated. */
function InvalidInvitation({ missing }: { missing: boolean }) {
  const { t } = useTranslation('iam')
  return (
    <div className="grid gap-5">
      <div role="alert" className="grid gap-2 rounded-xl bg-warning/12 p-4 text-warning">
        <p className="flex items-center gap-2 font-semibold">
          <MailXIcon className="size-5 shrink-0" aria-hidden="true" />
          {missing ? t('activate.missingTitle') : t('activate.invalidTitle')}
        </p>
        <p className="text-sm font-medium">
          {missing ? t('activate.missingDescription') : t('activate.invalidDescription')}
        </p>
      </div>
      <p className="text-sm text-muted-foreground">{t('activate.invalidSignIn')}</p>
      <Button asChild size="lg" className="w-full">
        <Link to="/login">{t('activate.signIn')}</Link>
      </Button>
    </div>
  )
}

interface ActivateFormProps {
  token: string
  details: ActivationCheck
  onTokenInvalid: () => void
}

function ActivateForm({ token, details, onTokenInvalid }: ActivateFormProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const router = useRouter()
  const queryClient = useQueryClient()
  const activate = useActivateAccount({ mutation: { meta: { ignoreUnauthenticated: true } } })
  const alert = useFormAlert()
  const { email, companyName } = details

  const schema = useMemo(
    () =>
      z
        .object({
          password: newPasswordSchema(t, email),
          confirmPassword: confirmPasswordSchema(t),
        })
        .refine((values) => values.confirmPassword === values.password, {
          error: t('newPassword.mismatch'),
          path: ['confirmPassword'],
        }),
    [t, email],
  )
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirmPassword: '' },
  })

  const onSubmit = handleSubmit(async ({ password }) => {
    alert.clear()
    let code: string
    try {
      const response = await activate.mutateAsync({ data: { token, password } })
      code = response.company.code.toLowerCase()
    } catch (error) {
      if (isTokenInvalid(error)) {
        onTokenInvalid()
        return
      }
      const policy = passwordPolicyMessage(t, error)
      if (policy) setError('password', { message: policy }, { shouldFocus: true })
      else alert.show(problemMessage(tc, error))
      return
    }
    // A new session (the cookie): drop anything cached for a previous one, load /me, and open
    // the company that invited the person.
    await whileEndingSession(async () => {
      await queryClient.cancelQueries()
      queryClient.clear()
    })
    await loadSession(queryClient).catch(() => null)
    toast.success(t('activate.welcome', { company: companyName }))
    await router.navigate({ to: '/$company', params: { company: code }, replace: true })
  })

  return (
    <form noValidate onSubmit={onSubmit} className="grid gap-5">
      {alert.message && <FormAlert ref={alert.ref} message={alert.message} />}
      <FormField label={t('activate.email')} description={t('activate.emailHint')}>
        {/* Also the username for password managers saving the new password. */}
        <Input
          type="email"
          name="username"
          value={email}
          readOnly
          autoComplete="username"
          className="bg-muted"
        />
      </FormField>
      <NewPasswordFields
        password={watch('password')}
        email={email}
        passwordField={register('password')}
        confirmField={register('confirmPassword')}
        passwordError={errors.password?.message}
        confirmError={errors.confirmPassword?.message}
      />
      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? t('activate.submitting') : t('activate.submit')}
      </Button>
    </form>
  )
}
