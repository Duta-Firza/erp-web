import { Link } from '@tanstack/react-router'
import { ArrowRightIcon, InfoIcon, MessageSquareTextIcon, TriangleAlertIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BiloIllustration } from '@/components/bilo/bilo-illustration'
import { List, ListItem } from '@/components/list'
import { SegmentedControl } from '@/components/segmented-control'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useAppLink } from './app-links'
import type {
  AppLinkTarget,
  HelpArticle,
  HelpArticleId,
  HelpBlock,
  HelpKey,
  HelpPlatform,
  HelpStep,
} from './content/types'
import { useFeedback } from './feedback/use-feedback'
import { InstallActions } from './install-actions'
import { detectPlatform } from './platform'
import { UiHintChip } from './ui-hint-chip'

/** An article's string, by field (`title`, `summary`, `keywords`). */
export function articleKey(id: HelpArticleId, field: 'title' | 'summary' | 'keywords'): HelpKey {
  // Every article has the three fields: the template type checks them against help.json.
  return `articles.${id}.${field}` as const
}

/** The summary beside BILO's pose, if the article has one. */
export function ArticleIntro({ article }: { article: HelpArticle }) {
  const { t } = useTranslation('help')
  return (
    <div className="flex items-center gap-3">
      {article.pose && <BiloIllustration pose={article.pose} size="sm" />}
      <p className="text-base text-pretty text-muted-foreground">
        {t(articleKey(article.id, 'summary'))}
      </p>
    </div>
  )
}

/** Numbered steps, each with its UI hints and at most one small BILO. */
export function StepList({ steps }: { steps: readonly HelpStep[] }) {
  const { t } = useTranslation('help')
  return (
    <ol className="grid gap-3">
      {steps.map((step, index) => (
        <li key={step.text} className="flex items-start gap-3 text-sm">
          <span
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted font-semibold tabular-nums"
            aria-hidden="true"
          >
            {index + 1}
          </span>
          <div className="min-w-0 flex-1 space-y-2 pt-1">
            <p className="text-pretty">{t(step.text)}</p>
            {step.hints && step.hints.length > 0 && (
              <p className="flex flex-wrap gap-1.5">
                {step.hints.map((hint) => (
                  <UiHintChip key={`${hint.kind}:${hint.label}`} hint={hint} />
                ))}
              </p>
            )}
          </div>
          {step.pose && <BiloIllustration pose={step.pose} size="xs" />}
        </li>
      ))}
    </ol>
  )
}

function PlatformTabs({ tabs }: { tabs: Extract<HelpBlock, { kind: 'platforms' }>['tabs'] }) {
  const { t } = useTranslation('help')
  const detected = detectPlatform()
  const [platform, setPlatform] = useState<HelpPlatform>(
    tabs.some((tab) => tab.platform === detected) ? detected : (tabs[0]?.platform ?? 'android'),
  )
  const current = tabs.find((tab) => tab.platform === platform) ?? tabs[0]
  return (
    <div className="grid gap-4">
      <SegmentedControl
        label={t('article.platformsLabel')}
        value={platform}
        options={tabs.map((tab) => ({
          value: tab.platform,
          label: t(`article.platforms.${tab.platform}`),
        }))}
        onValueChange={setPlatform}
      />
      {current && <StepList steps={current.steps} />}
    </div>
  )
}

function AppLinkBlock({ to, label }: { to: AppLinkTarget; label: HelpKey }) {
  const { t } = useTranslation('help')
  const link = useAppLink(to)
  if (!link) return null
  return (
    <div>
      <Button asChild variant="outline" className="w-full sm:w-auto">
        <Link to={link.to} params={link.params}>
          {t(label)}
          <ArrowRightIcon aria-hidden="true" />
        </Link>
      </Button>
    </div>
  )
}

function Block({ block }: { block: HelpBlock }) {
  const { t } = useTranslation('help')
  switch (block.kind) {
    case 'paragraph':
      return <p className="text-sm text-pretty">{t(block.text)}</p>
    case 'steps':
      return <StepList steps={block.items} />
    case 'tip':
      return (
        <aside
          aria-label={t('article.tip')}
          className="flex items-center gap-3 rounded-xl bg-muted/60 p-3 text-sm"
        >
          <BiloIllustration pose="tip" size="xs" />
          <p className="text-pretty">{t(block.text)}</p>
        </aside>
      )
    case 'note': {
      const Icon = block.tone === 'warning' ? TriangleAlertIcon : InfoIcon
      return (
        <aside
          aria-label={t(block.tone === 'warning' ? 'article.warning' : 'article.note')}
          className={cn(
            'flex items-start gap-3 rounded-xl border p-3 text-sm',
            block.tone === 'warning'
              ? 'border-warning/40 bg-warning/8'
              : 'border-info/30 bg-info/8',
          )}
        >
          <Icon
            className={cn(
              'mt-0.5 size-4 shrink-0',
              block.tone === 'warning' ? 'text-warning' : 'text-info',
            )}
            aria-hidden="true"
          />
          <p className="text-pretty">{t(block.text)}</p>
        </aside>
      )
    }
    case 'platforms':
      return <PlatformTabs tabs={block.tabs} />
    case 'link':
      return <AppLinkBlock to={block.to} label={block.label} />
  }
}

/** The article's blocks, in order. "Pasang aplikasi" also offers the install prompt. */
export function ArticleBlocks({ article }: { article: HelpArticle }) {
  return (
    <div className="grid gap-5">
      {article.id === 'install-app' && <InstallActions />}
      {article.blocks.map((block, index) => (
        // Blocks are static content in a fixed order.
        // biome-ignore lint/suspicious/noArrayIndexKey: the order never changes
        <Block key={index} block={block} />
      ))}
    </div>
  )
}

/** "Artikel terkait": links to the related articles. */
export function RelatedArticles({ article }: { article: HelpArticle }) {
  const { t } = useTranslation('help')
  const headingId = useId()
  if (!article.related || article.related.length === 0) return null
  return (
    <section aria-labelledby={headingId} className="grid gap-3">
      <h2 id={headingId} className="text-base font-semibold">
        {t('article.related')}
      </h2>
      <List>
        {article.related.map((id) => (
          <ListItem
            key={id}
            title={t(articleKey(id, 'title'))}
            description={t(articleKey(id, 'summary'))}
            to="/help/$articleId"
            params={{ articleId: id }}
          />
        ))}
      </List>
    </section>
  )
}

/** "Apakah ini membantu?": opens the feedback form about this article. */
export function ArticleFeedback({ article }: { article: HelpArticle }) {
  const { t } = useTranslation('help')
  const feedback = useFeedback()
  const headingId = useId()
  if (!feedback.available) return null
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <h2 id={headingId} className="text-base font-semibold">
          {t('article.helpful')}
        </h2>
        <p className="text-sm text-pretty text-muted-foreground">
          {t('article.helpfulDescription')}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        className="w-full sm:w-auto"
        onClick={() => feedback.open({ category: 'suggestion', articleId: article.id })}
      >
        <MessageSquareTextIcon aria-hidden="true" />
        {t('article.sendFeedback')}
      </Button>
    </section>
  )
}
