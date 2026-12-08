import { Link, useRouter } from '@tanstack/react-router'
import { CircleAlertIcon, CircleCheckIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import type { LoginMfaRequired, MfaVerifyResponse } from '@/api/generated/model'
import { Button } from '@/components/ui/button'
import { LoginForm } from './login-form'
import { type MfaLoginMode, MfaLoginStep } from './mfa/mfa-login-step'
import { RECOVERY_CODES_LOW } from './mfa/recovery'
import { PublicPage } from './public-page'

/** A message shown above the form, for example after the password was reset (IAM-02). */
export type LoginNotice = 'password-reset'

interface LoginPageProps {
  onSignedIn: () => Promise<void> | void
  notice?: LoginNotice
}

type Step =
  | { kind: 'password'; email: string; expired: boolean }
  | { kind: 'mfa'; email: string; challenge: LoginMfaRequired; mode: MfaLoginMode }

/**
 * The sign-in page (IAM-01). Mobile: full screen, branding on top, the form, and the language
 * switcher at the bottom. From 768px: a centred card on a neutral background. With 2FA (OPS-05) a
 * second step, "Verifikasi dua langkah", follows the password, with BILO `security`.
 */
export function LoginPage({ onSignedIn, notice }: LoginPageProps) {
  const { t } = useTranslation('iam')
  const router = useRouter()
  const [step, setStep] = useState<Step>({ kind: 'password', email: '', expired: false })

  const onVerified = async ({ recoveryCodesRemaining }: MfaVerifyResponse) => {
    if (recoveryCodesRemaining !== null) {
      const used = t('mfa.login.recoveryUsed', { count: recoveryCodesRemaining })
      if (recoveryCodesRemaining <= RECOVERY_CODES_LOW) {
        toast.warning(used, {
          description: t('mfa.login.recoveryLow'),
          duration: 15_000,
          action: {
            label: t('mfa.login.regenerate'),
            onClick: () => void router.navigate({ to: '/account/security' }),
          },
        })
      } else {
        toast.info(used)
      }
    }
    await onSignedIn()
  }

  if (step.kind === 'mfa') {
    return (
      <PublicPage
        title={t('mfa.login.title')}
        description={
          step.mode === 'totp' ? t('mfa.login.description') : t('mfa.login.recoveryDescription')
        }
        hero={{
          pose: 'security',
          heading: t('mfa.login.heroHeading'),
          text: t('mfa.login.heroText'),
        }}
      >
        <MfaLoginStep
          challenge={step.challenge}
          mode={step.mode}
          onModeChange={(mode) => setStep({ ...step, mode })}
          onVerified={onVerified}
          onExpired={() => setStep({ kind: 'password', email: step.email, expired: true })}
          onBack={() => setStep({ kind: 'password', email: step.email, expired: false })}
        />
      </PublicPage>
    )
  }

  return (
    <PublicPage
      title={t('login.title')}
      description={t('login.description')}
      hero={{ pose: 'welcome', heading: t('hero.login.heading'), text: t('hero.login.text') }}
    >
      {step.expired ? (
        <p
          role="status"
          className="mb-5 flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning"
        >
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{t('mfa.login.expired')}</span>
        </p>
      ) : (
        notice === 'password-reset' && (
          <p
            role="status"
            className="mb-5 flex items-start gap-2 rounded-lg bg-success/12 px-3 py-2.5 text-sm font-medium text-success"
          >
            <CircleCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{t('login.passwordResetNotice')}</span>
          </p>
        )
      )}
      <LoginForm
        // A fresh form (empty password) each time the step comes back.
        key={step.email}
        defaultEmail={step.email}
        onSignedIn={onSignedIn}
        onMfaRequired={(challenge, email) =>
          setStep({ kind: 'mfa', email, challenge, mode: 'totp' })
        }
      />
      <Button variant="link" className="mt-3 self-center" asChild>
        <Link to="/forgot-password">{t('login.forgotPassword')}</Link>
      </Button>
    </PublicPage>
  )
}
