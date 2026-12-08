import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetBranding } from '@/api/generated/endpoints/org/org'
import { Avatar } from '@/components/avatar'
import { BiloHero, type BiloHeroContent } from '@/components/bilo/bilo-hero'
import { BiloIllustration } from '@/components/bilo/bilo-illustration'
import { BrandMark } from '@/components/brand-mark'
import { LanguageSwitcher } from '@/components/language-switcher'
import { OfflineBanner } from '@/components/offline-banner'
import { Skeleton } from '@/components/ui/skeleton'
import { followSuggestedLanguage } from '@/i18n'
import { refetchOnImageError } from '@/lib/presigned-image'
import { useDocumentTitle } from '@/lib/use-document-title'
import { cn } from '@/lib/utils'
import { PrivacyLink } from '@/modules/privacy/privacy-link'

/** The group's logo (or initials) and name, from the public branding endpoint (ORG-01, PLT-02). */
export function GroupBranding() {
  const { t } = useTranslation()
  const branding = useGetBranding({ query: { staleTime: 60_000 } })
  const defaultLocale = branding.data?.defaultLocale

  // The group's default language applies until the user picks one on this device.
  useEffect(() => {
    void followSuggestedLanguage(defaultLocale)
  }, [defaultLocale])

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
      {/* Presigned logo URLs expire: a broken image refetches the branding for a fresh one. */}
      <Avatar
        name={groupName}
        src={logoUrl}
        size="xl"
        decorative
        onImageError={refetchOnImageError(branding)}
      />
      <p className="text-lg font-semibold text-balance">{groupName}</p>
    </div>
  )
}

interface PublicPageProps {
  /** The page's h1, also the document title. */
  title: string
  description?: ReactNode
  /**
   * BILO and a friendly greeting (BRD-01). From 1024px BILO stands beside the form at `xl`, with
   * the greeting; below that, BILO is small above the title and the form stays above the fold.
   */
  hero?: BiloHeroContent
  /** A wider card from 768px (at most 560px), for the 2FA setup (OPS-05). */
  wide?: boolean
  children: ReactNode
}

/**
 * The frame of the pages used without a session (IAM-01 to IAM-03): sign in, forgot and reset
 * password, activate. Mobile: full screen, branding on top, the content, and the language switch
 * at the bottom; the page scrolls, so forms stay usable with the keyboard open. From 768px: a
 * centred card on a neutral background, and from 1024px BILO's hero beside it. The footer links
 * to "Kebijakan privasi" (OPS-05), readable before signing in.
 */
export function PublicPage({ title, description, hero, wide = false, children }: PublicPageProps) {
  useDocumentTitle(title)

  return (
    <div className="flex min-h-dvh flex-col bg-background md:bg-muted">
      <OfflineBanner />
      <div className="flex flex-1 flex-col pt-(--safe-top) pb-(--safe-bottom) md:items-center md:justify-center md:py-12 lg:flex-row lg:gap-16 lg:px-page">
        {hero && <BiloHero {...hero} className="hidden lg:flex" />}
        <main
          className={cn(
            'flex w-full flex-1 flex-col px-page pt-10 pb-6 md:flex-none md:rounded-2xl md:bg-card md:p-8 md:shadow-sm md:ring-1 md:ring-foreground/10',
            wide ? 'md:max-w-140' : 'md:max-w-md',
          )}
        >
          <GroupBranding />
          {hero && (
            // Below 1024px BILO is a companion beside the greeting, not a second logo.
            <div className="mt-6 flex items-center gap-3 lg:hidden">
              <BiloIllustration pose={hero.pose} size="sm" />
              <div className="min-w-0 space-y-0.5">
                <p className="font-semibold text-balance">{hero.heading}</p>
                <p className="text-sm text-pretty text-muted-foreground">{hero.text}</p>
              </div>
            </div>
          )}
          <div className={cn('mb-6 space-y-1', hero ? 'mt-5 lg:mt-8' : 'mt-8')}>
            <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
          </div>
          {children}
          <div className="mt-auto grid gap-2 pt-10 md:mt-8 md:pt-0">
            <LanguageSwitcher />
            <PrivacyLink className="justify-self-center" />
          </div>
        </main>
      </div>
    </div>
  )
}
