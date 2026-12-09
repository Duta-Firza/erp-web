import { Link } from '@tanstack/react-router'
import { ArrowLeftIcon } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  ArticleBlocks,
  ArticleFeedback,
  ArticleIntro,
  articleKey,
  RelatedArticles,
} from './article-view'
import { articleById, articlesOfTopic } from './content'
import { type HelpArticle, isHelpArticleId } from './content/types'

function BackToHelp() {
  const { t } = useTranslation('help')
  return (
    <Button asChild variant="ghost" className="-ml-3 w-fit">
      <Link to="/help">
        <ArrowLeftIcon aria-hidden="true" />
        {t('article.back')}
      </Link>
    </Button>
  )
}

/** From 1024 px: the other articles of the topic, beside the article. */
function TopicNav({ article }: { article: HelpArticle }) {
  const { t } = useTranslation('help')
  const headingId = useId()
  return (
    <nav aria-labelledby={headingId} className="hidden lg:block">
      <div className="sticky top-(--sticky-top) grid gap-2">
        <h2 id={headingId} className="px-2 text-sm font-semibold text-muted-foreground">
          {t(`topics.${article.topic}.title`)}
        </h2>
        <ul className="grid gap-0.5">
          {articlesOfTopic(article.topic).map((other) => (
            <li key={other.id}>
              <Link
                to="/help/$articleId"
                params={{ articleId: other.id }}
                aria-current={other.id === article.id ? 'page' : undefined}
                className={cn(
                  'block rounded-md px-2 py-2 text-sm transition-colors hover:bg-accent',
                  other.id === article.id && 'bg-accent font-medium text-accent-foreground',
                )}
              >
                {t(articleKey(other.id, 'title'))}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  )
}

/**
 * One guide (`/help/$articleId`, OPS-06): the title, the summary with BILO, the blocks, the related
 * articles and "Apakah ini membantu?". A readable column; from 1024 px the topic's articles sit on
 * the left.
 */
export function HelpArticlePage({ articleId }: { articleId: string }) {
  const { t } = useTranslation('help')
  if (!isHelpArticleId(articleId)) {
    return (
      <div className="mx-auto grid w-full max-w-3xl gap-4">
        <BackToHelp />
        <PageHeader title={t('article.notFoundTitle')} />
        <EmptyState
          illustration="search"
          illustrationSize="sm"
          title={t('search.emptyTitle')}
          description={t('article.notFound')}
          action={
            <Button asChild variant="outline">
              <Link to="/help">{t('article.back')}</Link>
            </Button>
          }
        />
      </div>
    )
  }
  const article = articleById(articleId)
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <TopicNav article={article} />
      <article className="grid min-w-0 max-w-3xl gap-6">
        <div className="grid gap-2">
          <BackToHelp />
          <PageHeader title={t(articleKey(article.id, 'title'))} className="mb-0 md:mb-0" />
          <ArticleIntro article={article} />
        </div>
        <ArticleBlocks article={article} />
        <RelatedArticles article={article} />
        <ArticleFeedback article={article} />
      </article>
    </div>
  )
}
