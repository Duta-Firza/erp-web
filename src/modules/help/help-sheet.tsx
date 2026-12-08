import { Link } from '@tanstack/react-router'
import { BookOpenIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/components/error-state'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useLazyNamespace } from '@/i18n/lazy-namespaces'
import { ArticleBlocks, ArticleFeedback, articleKey } from './article-view'
import { articleById } from './content'
import type { HelpArticleId } from './content/types'

interface HelpSheetProps {
  articleId: HelpArticleId
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * A guide over the current page (OPS-06), from the "?" in its header: a bottom sheet (90dvh) on
 * phones, a dialog on tablets, and a side panel (at most 480 px) from 1024 px. "Buka di Bantuan"
 * opens the full article.
 */
export default function HelpSheet({ articleId, open, onOpenChange }: HelpSheetProps) {
  const { t } = useTranslation()
  const { state, retry } = useLazyNamespace('help')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="h-[90dvh] content-start lg:inset-y-0 lg:top-0 lg:right-0 lg:left-auto lg:h-dvh lg:max-h-dvh lg:w-full lg:max-w-[480px] lg:translate-x-0 lg:translate-y-0 lg:rounded-none lg:rounded-l-2xl lg:data-open:slide-in-from-right lg:data-closed:slide-out-to-right"
      >
        {state === 'ready' ? (
          <SheetArticle articleId={articleId} onNavigate={() => onOpenChange(false)} />
        ) : state === 'failed' ? (
          <>
            <DialogTitle className="sr-only">{t('help.pageButton')}</DialogTitle>
            <ErrorState compact onRetry={retry} />
          </>
        ) : (
          <>
            <DialogTitle className="sr-only">{t('help.pageButton')}</DialogTitle>
            <div className="grid gap-3" aria-busy="true">
              <Skeleton className="h-7 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function SheetArticle({
  articleId,
  onNavigate,
}: {
  articleId: HelpArticleId
  onNavigate: () => void
}) {
  const { t } = useTranslation('help')
  const article = articleById(articleId)
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t(articleKey(article.id, 'title'))}</DialogTitle>
        <DialogDescription>{t(articleKey(article.id, 'summary'))}</DialogDescription>
      </DialogHeader>
      <ArticleBlocks article={article} />
      <ArticleFeedback article={article} />
      <DialogFooter className="sticky bottom-0 -mx-4 bg-popover px-4 pt-2 md:-mx-6 md:px-6">
        <Button asChild variant="outline" className="w-full md:w-auto">
          <Link to="/help/$articleId" params={{ articleId: article.id }} onClick={onNavigate}>
            <BookOpenIcon aria-hidden="true" />
            {t('article.openInHelp')}
          </Link>
        </Button>
      </DialogFooter>
    </>
  )
}
