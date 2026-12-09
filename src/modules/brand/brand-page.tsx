import { CheckIcon, PlusIcon, XIcon } from 'lucide-react'
import { type CSSProperties, type ReactNode, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { APP_FULL_NAME, APP_NAME } from '@/app/brand'
import { BiloGreeting } from '@/components/bilo/bilo-greeting'
import { BiloIllustration, biloSizes } from '@/components/bilo/bilo-illustration'
import { BiloLoading } from '@/components/bilo/bilo-loading'
import { BiloSuccess } from '@/components/bilo/bilo-success'
import { BILO_COLORS, SPROUT_GREEN } from '@/components/bilo/palette'
import { biloPoses } from '@/components/bilo/poses'
import { BrandMark } from '@/components/brand-mark'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, OfflineState } from '@/components/query-states'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/*
 * The brand guideline page (BRD-01, "Brand guideline page"). Self-contained: it needs no company,
 * session or API data, so moving it to a public `/brand` later is only a routing change.
 */

function Section({
  title,
  intro,
  children,
}: {
  title: string
  intro?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid gap-5">
      {/* Printed, a title never ends a page, and a panel never splits across two. */}
      <div className="grid gap-1 break-after-avoid">
        <h2 id={id} className="text-xl font-semibold tracking-tight">
          {title}
        </h2>
        {intro && <p className="max-w-2xl text-sm text-pretty text-muted-foreground">{intro}</p>}
      </div>
      {children}
    </section>
  )
}

function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        'break-inside-avoid rounded-xl bg-card p-4 ring-1 ring-foreground/10 md:p-5',
        className,
      )}
    >
      {children}
    </div>
  )
}

function SubTitle({ children }: { children: ReactNode }) {
  return <h3 className="text-base font-semibold">{children}</h3>
}

function IdentitySection() {
  const { t } = useTranslation('brand')
  const { t: tc } = useTranslation()
  return (
    <Section title={t('sections.identity')}>
      <Panel className="flex flex-col items-center gap-6 text-center md:flex-row md:text-left">
        <BiloIllustration pose="welcome" size="lg" />
        <div className="grid min-w-0 gap-4">
          <div className="grid gap-1">
            <p className="text-3xl font-semibold tracking-tight">{APP_FULL_NAME}</p>
            <p className="text-lg text-pretty">
              <span className="sr-only">{t('identity.taglineLabel')}: </span>
              {tc('app.tagline')}
            </p>
          </div>
          <p className="max-w-2xl text-sm text-pretty text-muted-foreground">
            {t('identity.intro')}
          </p>
          <p className="text-sm">
            <span className="font-medium">{t('identity.messageLabel')}: </span>
            {t('identity.message')}
          </p>
        </div>
      </Panel>
    </Section>
  )
}

const letters = ['b', 'i', 'l', 'o'] as const

function MeaningSection() {
  const { t } = useTranslation('brand')
  return (
    <Section title={t('sections.meaning')}>
      <div className="grid gap-3 md:grid-cols-2">
        <Panel>
          <p className="text-sm text-muted-foreground">{t('meaning.idLabel')}</p>
          <p className="mt-1 font-medium text-pretty">{t('meaning.idValue')}</p>
        </Panel>
        <Panel>
          <p className="text-sm text-muted-foreground">{t('meaning.enLabel')}</p>
          <p className="mt-1 font-medium text-pretty">{t('meaning.enValue')}</p>
        </Panel>
      </div>
      <SubTitle>{t('meaning.lettersLabel')}</SubTitle>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {letters.map((letter) => (
          <li key={letter}>
            <Panel className="flex h-full items-start gap-4">
              <span
                aria-hidden="true"
                className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary text-2xl font-bold text-primary-foreground"
              >
                {letter.toUpperCase()}
              </span>
              <div className="grid min-w-0 gap-1">
                <p className="font-semibold">
                  <span className="sr-only">{letter.toUpperCase()}: </span>
                  {t(`meaning.letters.${letter}.area`)}
                </p>
                <p className="text-sm text-pretty text-muted-foreground">
                  {t(`meaning.letters.${letter}.description`)}
                </p>
              </div>
            </Panel>
          </li>
        ))}
      </ul>
    </Section>
  )
}

const traits = ['friendly', 'helpful', 'smart', 'reliable', 'playful'] as const

function PersonalitySection() {
  const { t } = useTranslation('brand')
  return (
    <Section title={t('sections.personality')} intro={t('personality.intro')}>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {traits.map((trait) => (
          <li key={trait}>
            <Panel className="h-full">
              <p className="font-semibold">{t(`personality.traits.${trait}.name`)}</p>
              <p className="mt-1 text-sm text-pretty text-muted-foreground">
                {t(`personality.traits.${trait}.description`)}
              </p>
            </Panel>
          </li>
        ))}
      </ul>
    </Section>
  )
}

const parts = ['head', 'face', 'ears', 'sprout', 'body', 'limbs'] as const
const dos = ['registry', 'colours', 'room'] as const
const donts = ['distort', 'friends', 'coral', 'filler', 'text'] as const

function CharacterSection() {
  const { t } = useTranslation('brand')
  return (
    <Section title={t('sections.character')} intro={t('character.intro')}>
      <Panel className="grid items-center gap-6 md:grid-cols-[auto_1fr]">
        <BiloIllustration pose="happy" size="lg" className="mx-auto" />
        <div className="grid gap-4">
          <SubTitle>{t('character.anatomyLabel')}</SubTitle>
          <dl className="grid gap-3 sm:grid-cols-2">
            {parts.map((part) => (
              <div key={part}>
                <dt className="text-sm font-medium">{t(`character.parts.${part}.name`)}</dt>
                <dd className="text-sm text-pretty text-muted-foreground">
                  {t(`character.parts.${part}.description`)}
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-sm">
            <span className="font-medium">{t('character.expressionsLabel')}: </span>
            {t('character.expressions')}
          </p>
        </div>
      </Panel>
      <div className="grid gap-3 md:grid-cols-2">
        <Panel>
          <SubTitle>{t('character.doLabel')}</SubTitle>
          <ul className="mt-3 grid gap-2">
            {dos.map((rule) => (
              <li key={rule} className="flex items-start gap-2 text-sm">
                <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                {t(`character.do.${rule}`)}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel>
          <SubTitle>{t('character.dontLabel')}</SubTitle>
          <ul className="mt-3 grid gap-2">
            {donts.map((rule) => (
              <li key={rule} className="flex items-start gap-2 text-sm">
                <XIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
                {t(`character.dont.${rule}`)}
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </Section>
  )
}

const sizePixels = { xs: 40, sm: 72, md: 128, lg: 200, xl: 280 } as const

function PosesSection() {
  const { t } = useTranslation('brand')
  return (
    <Section title={t('sections.poses')} intro={t('poses.intro')}>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {biloPoses.map((pose) => (
          <li key={pose}>
            <Panel className="flex h-full flex-col items-center gap-3 text-center">
              <BiloIllustration pose={pose} size="md" />
              <div className="grid gap-1">
                <p>
                  <span className="sr-only">{t('poses.identifierLabel')}: </span>
                  <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-sm">
                    {pose}
                  </code>
                </p>
                <p className="text-sm text-pretty text-muted-foreground">
                  {t(`poses.useCases.${pose}`)}
                </p>
              </div>
            </Panel>
          </li>
        ))}
      </ul>
      <SubTitle>{t('poses.sizesLabel')}</SubTitle>
      <Panel>
        <ul className="flex flex-wrap items-end gap-x-6 gap-y-4">
          {biloSizes
            .filter((size) => size !== 'xl')
            .map((size) => (
              <li key={size} className="flex flex-col items-center gap-2 text-center">
                <BiloIllustration pose="welcome" size={size} />
                <code className="font-mono text-sm">
                  {size} · {sizePixels[size]} px
                </code>
              </li>
            ))}
        </ul>
        <dl className="mt-4 grid gap-2 border-t pt-4 sm:grid-cols-2 lg:grid-cols-3">
          {biloSizes.map((size) => (
            <div key={size} className="text-sm">
              <dt className="inline font-mono font-medium">{size} </dt>
              <dd className="inline text-muted-foreground">
                ({sizePixels[size]} px): {t(`poses.sizes.${size}`)}
              </dd>
            </div>
          ))}
        </dl>
      </Panel>
      <p className="text-sm text-pretty">
        <span className="font-medium">{t('poses.whereNotLabel')}: </span>
        {t('poses.whereNot')}
      </p>
    </Section>
  )
}

const colors = [
  { key: 'navy', hex: BILO_COLORS.navy },
  { key: 'cyan', hex: BILO_COLORS.cyan },
  { key: 'white', hex: BILO_COLORS.white },
  { key: 'silver', hex: BILO_COLORS.silver },
  { key: 'orange', hex: BILO_COLORS.orange },
  { key: 'coral', hex: BILO_COLORS.coral },
] as const

const rules = ['dominant', 'accents', 'notAll', 'neutrals'] as const

/** The values in src/index.css, as documented in design-principles.md. */
const tokens = [
  { name: '--primary', light: '#102D68', dark: '#57B8E3', use: 'primary' },
  { name: '--ring', light: '#102D68', dark: '#57B8E3', use: 'ring' },
  { name: '--brand-cyan', light: '#12A9D6', dark: '#238CB0', use: 'brand' },
] as const

function Swatch({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <span
      aria-hidden="true"
      className={cn('block h-10 rounded-lg ring-1 ring-foreground/15 ring-inset', className)}
      style={style}
    />
  )
}

function PaletteSection() {
  const { t } = useTranslation('brand')
  return (
    <Section title={t('sections.palette')} intro={t('palette.intro')}>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {colors.map(({ key, hex }) => (
          <li key={key}>
            <Panel className="grid h-full content-start gap-3">
              <Swatch className="h-16" style={{ backgroundColor: hex }} />
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-semibold">{t(`palette.colors.${key}.name`)}</p>
                <code className="font-mono text-sm">{hex}</code>
              </div>
              <dl className="grid gap-1 text-sm">
                <div>
                  <dt className="inline font-medium">{t('palette.roleLabel')}: </dt>
                  <dd className="inline text-muted-foreground">
                    {t(`palette.colors.${key}.role`)}
                  </dd>
                </div>
                <div>
                  <dt className="inline font-medium">{t('palette.limitLabel')}: </dt>
                  <dd className="inline text-muted-foreground">
                    {t(`palette.colors.${key}.limit`)}
                  </dd>
                </div>
              </dl>
            </Panel>
          </li>
        ))}
      </ul>
      <Panel className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="size-8 shrink-0 rounded-full ring-1 ring-foreground/15 ring-inset"
          style={{ backgroundColor: SPROUT_GREEN.base }}
        />
        <p className="text-sm text-pretty">
          {t('palette.sprout')} <code className="font-mono">{SPROUT_GREEN.base}</code>
        </p>
      </Panel>
      <div className="grid gap-3 md:grid-cols-2">
        <Panel>
          <SubTitle>{t('palette.rulesLabel')}</SubTitle>
          <ul className="mt-3 grid list-disc gap-1.5 pl-5 text-sm">
            {rules.map((rule) => (
              <li key={rule}>{t(`palette.rules.${rule}`)}</li>
            ))}
          </ul>
        </Panel>
        <Panel>
          <SubTitle>{t('palette.tokensLabel')}</SubTitle>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">
            {t('palette.tokensIntro')}
          </p>
          <ul className="mt-3 grid gap-3">
            {tokens.map((token) => (
              <li key={token.name} className="grid grid-cols-[1fr_auto_auto] items-center gap-3">
                <div className="min-w-0">
                  <code className="font-mono text-sm">{token.name}</code>
                  <p className="text-sm text-pretty text-muted-foreground">
                    {t(`palette.tokens.${token.use}`)}
                  </p>
                </div>
                <div className="grid justify-items-center gap-1">
                  <Swatch className="w-12" style={{ backgroundColor: token.light }} />
                  <span className="text-xs text-muted-foreground">{t('palette.lightLabel')}</span>
                </div>
                <div className="grid justify-items-center gap-1">
                  <Swatch className="w-12" style={{ backgroundColor: token.dark }} />
                  <span className="text-xs text-muted-foreground">{t('palette.darkLabel')}</span>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </Section>
  )
}

const principles = ['friendly', 'simple', 'positive', 'humour', 'professional', 'noBlame'] as const
const examples = [
  'login',
  'loading',
  'empty',
  'error',
  'success',
  'notification',
  'search',
  'permission',
  'offline',
] as const

function VoiceSection() {
  const { t } = useTranslation('brand')
  return (
    <Section title={t('sections.voice')} intro={t('voice.intro')}>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {principles.map((principle) => (
          <li key={principle}>
            <Panel className="h-full">
              <p className="font-semibold">{t(`voice.principles.${principle}.name`)}</p>
              <p className="mt-1 text-sm text-pretty text-muted-foreground">
                {t(`voice.principles.${principle}.description`)}
              </p>
            </Panel>
          </li>
        ))}
      </ul>
      <SubTitle>{t('voice.examplesLabel')}</SubTitle>
      <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {examples.map((example) => (
          <li key={example}>
            <Panel className="grid h-full content-start gap-3">
              <p className="text-sm font-semibold">{t(`voice.examples.${example}.context`)}</p>
              <dl className="grid gap-2 text-sm">
                <div>
                  <dt className="sr-only">{t('voice.avoidLabel')}</dt>
                  <dd className="flex items-start gap-2 text-muted-foreground">
                    <XIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
                    {t(`voice.examples.${example}.avoid`)}
                  </dd>
                </div>
                <div>
                  <dt className="sr-only">{t('voice.biloLabel')}</dt>
                  <dd className="flex items-start gap-2">
                    <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                    {t(`voice.examples.${example}.bilo`)}
                  </dd>
                </div>
              </dl>
            </Panel>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function Example({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-2">
      <SubTitle>{title}</SubTitle>
      {children}
    </div>
  )
}

function UsageSection() {
  const { t } = useTranslation('brand')
  const { t: tc } = useTranslation()
  return (
    <Section title={t('sections.usage')} intro={t('usage.intro')}>
      <Example title={t('usage.examples.greeting')}>
        <BiloGreeting
          greeting={t('usage.greeting')}
          subline={t('usage.greetingSubline')}
          action={<Button variant="outline">{t('usage.greetingAction')}</Button>}
        />
      </Example>
      <div className="grid gap-6 lg:grid-cols-2">
        <Example title={t('usage.examples.empty')}>
          <EmptyState
            illustration="empty"
            title={t('usage.emptyTitle')}
            description={t('usage.emptyDescription')}
            action={
              <Button>
                <PlusIcon />
                {t('usage.emptyAction')}
              </Button>
            }
          />
        </Example>
        <Example title={t('usage.examples.success')}>
          <Panel className="p-0 md:p-0">
            <BiloSuccess
              title={t('usage.successTitle')}
              description={t('usage.successDescription')}
              actions={<Button>{t('usage.successAction')}</Button>}
            />
          </Panel>
        </Example>
        <Example title={t('usage.examples.error')}>
          <ErrorState onRetry={() => {}} />
        </Example>
        <Example title={t('usage.examples.noAccess')}>
          <NoAccessState />
        </Example>
        <Example title={t('usage.examples.offline')}>
          <OfflineState />
        </Example>
        <Example title={t('usage.examples.loading')}>
          <Panel className="p-0 md:p-0">
            <BiloLoading message={tc('bilo.loading')} />
          </Panel>
        </Example>
      </div>
    </Section>
  )
}

const nameRules = ['running', 'full'] as const

function NameSection() {
  const { t } = useTranslation('brand')
  return (
    <Section title={t('sections.name')} intro={t('name.intro')}>
      <div className="grid gap-3 md:grid-cols-2">
        <Panel className="grid content-start gap-4">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">{t('name.fullLabel')}</dt>
              <dd className="text-lg font-semibold">{APP_FULL_NAME}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t('name.shortLabel')}</dt>
              <dd className="text-lg font-semibold">{APP_NAME}</dd>
            </div>
          </dl>
          <ul className="grid list-disc gap-1.5 pl-5 text-sm">
            {nameRules.map((rule) => (
              <li key={rule}>{t(`name.rules.${rule}`)}</li>
            ))}
            <li>
              {t('name.rules.variables')} <code className="font-mono">{'{{appName}}'}</code>,{' '}
              <code className="font-mono">{'{{appFullName}}'}</code>
            </li>
            <li>
              {t('name.rules.source')} <code className="font-mono">src/app/brand.ts</code>
            </li>
          </ul>
        </Panel>
        <Panel className="grid content-start gap-4">
          <div>
            <SubTitle>{t('name.iconLabel')}</SubTitle>
            <p className="mt-1 text-sm text-pretty text-muted-foreground">
              {t('name.iconDescription')}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <BrandMark className="size-8" />
            <BrandMark className="size-12" />
            <BrandMark className="size-20" />
            <BrandMark className="size-28" />
          </div>
        </Panel>
      </div>
    </Section>
  )
}

export function BrandPage() {
  const { t } = useTranslation('brand')
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <div className="grid gap-12">
        <IdentitySection />
        <MeaningSection />
        <PersonalitySection />
        <CharacterSection />
        <PosesSection />
        <PaletteSection />
        <VoiceSection />
        <UsageSection />
        <NameSection />
      </div>
    </>
  )
}
