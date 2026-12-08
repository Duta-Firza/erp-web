import type { ReactNode } from 'react'
import { HelpButton } from '@/components/help-button'
import { useDocumentTitle } from '@/lib/use-document-title'
import { cn } from '@/lib/utils'
import type { HelpArticleId } from '@/modules/help/content/types'

interface PageHeaderProps {
  title: string
  description?: string
  /** Secondary actions. The primary action of a form or detail page goes in StickyActionBar. */
  actions?: ReactNode
  /** The page's guide in Bantuan (OPS-06): a "?" beside the title opens it over the page. */
  help?: HelpArticleId
  className?: string
}

/** The page's h1, description and actions. Also sets the document title. */
export function PageHeader({ title, description, actions, help, className }: PageHeaderProps) {
  useDocumentTitle(title)

  return (
    <div
      className={cn(
        'mb-6 flex flex-col gap-4 md:mb-8 md:flex-row md:items-end md:justify-between',
        className,
      )}
    >
      <div
        className={cn(
          'min-w-0',
          help ? 'grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1' : 'space-y-1',
        )}
      >
        <h1 className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">{title}</h1>
        {help && (
          <div className="col-start-2 row-span-2 row-start-1 -mt-1.5">
            <HelpButton articleId={help} />
          </div>
        )}
        {description && <p className="text-sm text-muted-foreground md:text-base">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
