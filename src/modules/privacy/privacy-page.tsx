import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { BrandMark } from '@/components/brand-mark'
import { ErrorState } from '@/components/error-state'
import { LanguageSwitcher } from '@/components/language-switcher'
import { OfflineBanner } from '@/components/offline-banner'
import { Skeleton } from '@/components/ui/skeleton'
import { useLazyNamespace } from '@/i18n/lazy-namespaces'
import { formatLocale } from '@/lib/format'
import { useDocumentTitle } from '@/lib/use-document-title'
import {
  PRIVACY_NOTICE_DATE,
  PRIVACY_NOTICE_VERSION,
  type PrivacyBlock,
  privacySections,
} from './privacy-notice'

/**
 * "Kebijakan privasi" (OPS-05, UU PDP): public, outside the signed-in shell, so anyone can read it
 * before signing in. A long-form variant of the public frame: the product name on top, the title,
 * the version and date, the contents, then the sections, and the language switch at the bottom.
 * A readable column (at most 720 px); from 1024 px the contents stay on the left while scrolling.
 */
export function PrivacyPage() {
  const { t, i18n } = useTranslation()
  const { state, retry } = useLazyNamespace('privacy')
  const title = t('privacyNotice.title')
  useDocumentTitle(title)

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <OfflineBanner />
      <header className="border-b pt-(--safe-top)">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-page">
          <Link to="/" className="flex min-h-11 min-w-0 items-center gap-2 rounded-md">
            <BrandMark className="size-7" />
            <span className="truncate font-semibold">{t('app.name')}</span>
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-page pt-8 pb-[max(--spacing(8),var(--safe-bottom))] lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-x-12 lg:pt-12">
        <div className="max-w-180 lg:col-start-2">
          <h1 className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">
            {title}
          </h1>
          {state === 'ready' && <PrivacyIntro language={i18n.resolvedLanguage ?? 'id'} />}
        </div>
        {state === 'ready' && <PrivacyContents />}
        <div className="max-w-180 lg:col-start-2">
          {state === 'loading' && <PrivacySkeleton />}
          {state === 'failed' && <ErrorState onRetry={retry} className="mt-8" />}
          {state === 'ready' && <PrivacySections />}
          <div className="mt-12 border-t pt-6">
            <LanguageSwitcher />
          </div>
        </div>
      </main>
    </div>
  )
}

function PrivacyIntro({ language }: { language: string }) {
  const { t } = useTranslation('privacy')
  const date = new Intl.DateTimeFormat(formatLocale(language), {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${PRIVACY_NOTICE_DATE}T00:00:00Z`))
  return (
    <div className="mt-2 space-y-3">
      <p className="text-sm text-muted-foreground">
        {t('version', { version: PRIVACY_NOTICE_VERSION, date })}
      </p>
      <p className="text-base text-pretty">{t('description')}</p>
    </div>
  )
}

/** The contents: under the intro on phones, and sticky on the left from 1024 px. */
function PrivacyContents() {
  const { t } = useTranslation('privacy')
  return (
    <nav
      aria-labelledby="privacy-contents"
      className="mt-8 max-w-180 rounded-xl border bg-card p-4 lg:sticky lg:top-8 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:self-start lg:border-0 lg:bg-transparent lg:p-0"
    >
      <h2 id="privacy-contents" className="mb-2 text-sm font-semibold text-muted-foreground">
        {t('contents')}
      </h2>
      <ol className="grid gap-0.5">
        {privacySections.map((section, index) => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              className="flex min-h-11 items-center gap-2 rounded-md px-2 py-1.5 text-sm leading-snug transition-colors hover:bg-accent hover:text-accent-foreground lg:min-h-9"
            >
              <span aria-hidden="true" className="w-5 shrink-0 text-muted-foreground tabular-nums">
                {index + 1}.
              </span>
              <span>{t(section.title)}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}

function PrivacySections() {
  const { t } = useTranslation('privacy')
  return (
    <div className="mt-10 grid gap-10">
      {privacySections.map((section, index) => (
        <section
          key={section.id}
          id={section.id}
          aria-labelledby={`${section.id}-title`}
          className="scroll-mt-6"
        >
          <h2 id={`${section.id}-title`} className="text-lg font-semibold text-balance">
            {index + 1}. {t(section.title)}
          </h2>
          <div className="mt-3 grid gap-3 text-base leading-relaxed text-pretty">
            {section.blocks.map((block) => (
              <PrivacyBlockView key={blockKey(block)} block={block} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

/** A block's first key: unique within the notice. */
function blockKey(block: PrivacyBlock): string {
  if (block.kind === 'paragraph') return block.text
  if (block.kind === 'list') return block.items[0] ?? 'list'
  return block.items[0]?.term ?? 'terms'
}

function PrivacyBlockView({ block }: { block: PrivacyBlock }) {
  const { t } = useTranslation('privacy')
  switch (block.kind) {
    case 'paragraph':
      return <p>{t(block.text)}</p>
    case 'list':
      return (
        <ul className="grid list-disc gap-1.5 pl-5 marker:text-muted-foreground">
          {block.items.map((item) => (
            <li key={item}>{t(item)}</li>
          ))}
        </ul>
      )
    case 'terms':
      return (
        <dl className="grid gap-3">
          {block.items.map((item) => (
            <div key={item.term} className="grid gap-0.5">
              <dt className="font-semibold">{t(item.term)}</dt>
              <dd className="text-muted-foreground">{t(item.text)}</dd>
            </div>
          ))}
        </dl>
      )
  }
}

function PrivacySkeleton() {
  const { t } = useTranslation()
  return (
    <div role="status" aria-label={t('states.loading')} className="mt-6 grid gap-3">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-5 w-full" />
      <Skeleton className="h-5 w-11/12" />
      <Skeleton className="mt-6 h-40 w-full rounded-xl" />
    </div>
  )
}
