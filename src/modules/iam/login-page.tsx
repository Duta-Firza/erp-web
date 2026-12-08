import { Link } from '@tanstack/react-router'
import { CircleCheckIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { LoginForm } from './login-form'
import { PublicPage } from './public-page'

/** A message shown above the form, for example after the password was reset (IAM-02). */
export type LoginNotice = 'password-reset'

interface LoginPageProps {
  onSignedIn: () => Promise<void> | void
  notice?: LoginNotice
}

/**
 * The sign-in page (IAM-01). Mobile: full screen, branding on top, the form, and the language
 * switcher at the bottom. From 768px: a centred card on a neutral background.
 */
export function LoginPage({ onSignedIn, notice }: LoginPageProps) {
  const { t } = useTranslation('iam')

  return (
    <PublicPage
      title={t('login.title')}
      description={t('login.description')}
      hero={{ pose: 'welcome', heading: t('hero.login.heading'), text: t('hero.login.text') }}
    >
      {notice === 'password-reset' && (
        <p
          role="status"
          className="mb-5 flex items-start gap-2 rounded-lg bg-success/12 px-3 py-2.5 text-sm font-medium text-success"
        >
          <CircleCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{t('login.passwordResetNotice')}</span>
        </p>
      )}
      <LoginForm onSignedIn={onSignedIn} />
      <Button variant="link" className="mt-3 self-center" asChild>
        <Link to="/forgot-password">{t('login.forgotPassword')}</Link>
      </Button>
    </PublicPage>
  )
}
