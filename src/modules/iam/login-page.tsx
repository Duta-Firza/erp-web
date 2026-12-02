import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetBranding } from '@/api/generated/endpoints/org/org'
import { Avatar } from '@/components/avatar'
import { BrandMark } from '@/components/brand-mark'
import { LanguageSwitcher } from '@/components/language-switcher'
import { OfflineBanner } from '@/components/offline-banner'
import { Skeleton } from '@/components/ui/skeleton'
import { followSuggestedLanguage } from '@/i18n'
import { useDocumentTitle } from '@/lib/use-document-title'
import { LoginForm } from './login-form'

/** The group's logo (or initials) and name, from the public branding endpoint (ORG-01). */
function LoginBranding() {
  const { t } = useTranslation()
  const branding = useGetBranding({ query: { staleTime: 5 * 60_000 } })
  const defaultLocale = branding.data?.defaultLocale

  // The group's default language applies until the user picks one on this device.
  useEffect(() => followSuggestedLanguage(defaultLocale), [defaultLocale])

  if (branding.isPending && branding.fetchStatus !== 'paused') {
    return (
      <div className="flex flex-col items-center gap-3" aria-busy="true">
        <Skeleton className="size-16 rounded-full" />
        <Skeleton className="h-7 w-44" />
      </div>
    )
  }
  if (!branding.data) {
    // Offline or unavailable: the app's own name and mark.
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <BrandMark className="size-14" />
        <p className="text-lg font-semibold">{t('app.name')}</p>
      </div>
    )
  }
  const { groupName, logoUrl } = branding.data
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <Avatar name={groupName} src={logoUrl} size="xl" decorative />
      <p className="text-lg font-semibold text-balance">{groupName}</p>
    </div>
  )
}

interface LoginPageProps {
  onSignedIn: () => Promise<void> | void
}

/**
 * The sign-in page (IAM-01). Mobile: full screen, branding on top, the form, and the language
 * switch at the bottom. From 768px: a centred card on a neutral background.
 */
export function LoginPage({ onSignedIn }: LoginPageProps) {
  const { t } = useTranslation('iam')
  useDocumentTitle(t('login.title'))

  return (
    <div className="flex min-h-dvh flex-col bg-background md:bg-muted">
      <OfflineBanner />
      <div className="flex flex-1 flex-col pt-(--safe-top) pb-(--safe-bottom) md:items-center md:justify-center md:py-12">
        <main className="flex w-full flex-1 flex-col px-page pt-10 pb-6 md:max-w-md md:flex-none md:rounded-2xl md:bg-card md:p-8 md:shadow-sm md:ring-1 md:ring-foreground/10">
          <LoginBranding />
          <div className="mt-8 mb-6 space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">{t('login.title')}</h1>
            <p className="text-sm text-muted-foreground">{t('login.description')}</p>
          </div>
          <LoginForm onSignedIn={onSignedIn} />
          <div className="mt-auto pt-10 md:mt-8 md:pt-0">
            <LanguageSwitcher />
          </div>
        </main>
      </div>
    </div>
  )
}
