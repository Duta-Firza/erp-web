import { Link } from '@tanstack/react-router'
import { ChevronRightIcon, InboxIcon, MessageSquarePlusIcon, SearchIcon } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BiloIllustration } from '@/components/bilo/bilo-illustration'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useMe } from '@/modules/iam/session'
import { isStandalone } from '@/modules/platform/notifications/push-device'
import { articleKey } from './article-view'
import { audiencesOf } from './audiences'
import { articlesOfTopic, helpTopics, topicsFor } from './content'
import type { HelpTopic } from './content/types'
import { useFeedback } from './feedback/use-feedback'
import { MIN_QUERY_LENGTH, searchHelp } from './help-search'
import { useHelpIndex } from './use-help-index'

interface HelpHomePageProps {
  query: string
  onQueryChange: (query: string) => void
}

/**
 * "Bantuan" (OPS-06): the search, "Untuk kamu" (the topics for the person's roles), every topic
 * with its articles, "Pasang aplikasi" while the app is not installed, the feedback entries, and
 * the privacy policy and app version at the bottom.
 */
export function HelpHomePage({ query, onQueryChange }: HelpHomePageProps) {
  const { t } = useTranslation('help')
  const searchId = useId()
  const searching = query.trim() !== ''

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8">
      <div>
        <PageHeader title={t('home.title')} description={t('home.description')} className="mb-4" />
        <div className="grid gap-2">
          <Label htmlFor={searchId} className="sr-only">
            {t('home.searchLabel')}
          </Label>
          <div className="relative">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id={searchId}
              type="search"
              inputMode="search"
              autoComplete="off"
              enterKeyHint="search"
              placeholder={t('home.searchPlaceholder')}
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              className="pl-9 lg:pl-8"
            />
          </div>
        </div>
      </div>
      {searching ? <SearchResults query={query} /> : <HelpOverview />}
    </div>
  )
}

function SearchResults({ query }: { query: string }) {
  const { t } = useTranslation('help')
  const index = useHelpIndex()
  const results = useMemo(() => searchHelp(index, query), [index, query])

  if (query.trim().length < MIN_QUERY_LENGTH) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        {t('search.minLength')}
      </p>
    )
  }
  if (results.length === 0) {
    return (
      <div role="status">
        <EmptyState
          illustration="search"
          title={t('search.emptyTitle')}
          description={t('search.empty')}
        />
      </div>
    )
  }
  return (
    <section aria-label={t('search.results', { count: results.length })} className="grid gap-3">
      <p className="text-sm text-muted-foreground" role="status">
        {t('search.results', { count: results.length })}
      </p>
      <List>
        {results.map((article) => (
          <ListItem
            key={article.id}
            title={t(articleKey(article.id, 'title'))}
            description={t(articleKey(article.id, 'summary'))}
            meta={
              <span className="text-xs text-muted-foreground">
                {t(`topics.${article.topic}.title`)}
              </span>
            }
            to="/help/$articleId"
            params={{ articleId: article.id }}
          />
        ))}
      </List>
    </section>
  )
}

function HelpOverview() {
  const { t } = useTranslation('help')
  const me = useMe()
  const forYou = topicsFor(audiencesOf(me))
  const forYouId = useId()
  const allId = useId()

  return (
    <>
      <section aria-labelledby={forYouId} className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id={forYouId} className="text-lg font-semibold">
            {t('home.forYou')}
          </h2>
          <a
            href="#help-all-topics"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {t('home.showAll')}
          </a>
        </div>
        <List>
          {forYou.map((topic) => (
            <ListItem
              key={topic.id}
              leading={<topic.icon />}
              title={t(`topics.${topic.id}.title`)}
              description={t('home.articleCount', { count: articlesOfTopic(topic.id).length })}
              onClick={() =>
                document
                  .getElementById(`help-topic-${topic.id}`)
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
            />
          ))}
        </List>
      </section>

      <InstallCard />

      <section aria-labelledby={allId} id="help-all-topics" className="grid scroll-mt-20 gap-3">
        <h2 id={allId} className="text-lg font-semibold">
          {t('home.allTopics')}
        </h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {helpTopics.map((topic) => (
            <TopicCard key={topic.id} topic={topic} />
          ))}
        </div>
      </section>

      <FeedbackLinks />
      <AboutLinks />
    </>
  )
}

function TopicCard({ topic }: { topic: HelpTopic }) {
  const { t } = useTranslation('help')
  const headingId = useId()
  return (
    <Card id={`help-topic-${topic.id}`} className="scroll-mt-20" aria-labelledby={headingId}>
      <CardContent className="gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <topic.icon className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            <h3 id={headingId} className="text-base font-semibold">
              {t(`topics.${topic.id}.title`)}
            </h3>
            <p className="text-sm text-pretty text-muted-foreground">
              {t(`topics.${topic.id}.description`)}
            </p>
          </div>
        </div>
        <ul className="-mx-2 grid">
          {articlesOfTopic(topic.id).map((article) => (
            <li key={article.id}>
              <Link
                to="/help/$articleId"
                params={{ articleId: article.id }}
                className="flex min-h-11 items-center gap-2 rounded-md px-2 py-2 text-sm font-medium transition-colors hover:bg-accent lg:min-h-9"
              >
                <span className="min-w-0 flex-1 text-pretty">
                  {t(articleKey(article.id, 'title'))}
                </span>
                <ChevronRightIcon
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

/** "Pasang aplikasi", with BILO's tip, while the app is not running installed. */
function InstallCard() {
  const { t } = useTranslation('help')
  const [installed] = useState(isStandalone)
  if (installed) return null
  return (
    <Link
      to="/help/$articleId"
      params={{ articleId: 'install-app' }}
      className="flex items-center gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 transition-colors hover:bg-accent"
    >
      <BiloIllustration pose="tip" size="xs" />
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="block text-base font-semibold">{t('home.install.title')}</span>
        <span className="block text-sm text-pretty text-muted-foreground">
          {t('home.install.description')}
        </span>
      </span>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  )
}

/** "Kirim masukan" and "Masukan saya" (OPS-06). */
function FeedbackLinks() {
  const { t } = useTranslation('help')
  const feedback = useFeedback()
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="grid gap-3">
      <h2 id={headingId} className="text-lg font-semibold">
        {t('home.more')}
      </h2>
      <List>
        {feedback.available && (
          <ListItem
            leading={<MessageSquarePlusIcon />}
            title={t('home.feedback.title')}
            description={t('home.feedback.description')}
            onClick={() => feedback.open()}
          />
        )}
        <ListItem
          leading={<InboxIcon />}
          title={t('home.myFeedback.title')}
          description={t('home.myFeedback.description')}
          to="/help/feedback"
        />
      </List>
    </section>
  )
}

function AboutLinks() {
  const { t } = useTranslation('help')
  return (
    <footer className="flex flex-col items-center gap-2 pb-4 text-center text-sm text-muted-foreground">
      <Link to="/privacy" className="font-medium text-primary underline-offset-4 hover:underline">
        {t('home.privacy')}
      </Link>
      <p>{t('home.version', { version: __APP_VERSION__ })}</p>
    </footer>
  )
}
