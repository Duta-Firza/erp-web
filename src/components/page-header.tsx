import type { ReactNode } from 'react'
import { useDocumentTitle } from '@/lib/use-document-title'
import { cn } from '@/lib/utils'

interface PageHeaderProps {
  title: string
  description?: string
  /** Secondary actions. The primary action of a form or detail page goes in StickyActionBar. */
  actions?: ReactNode
  className?: string
}

/** The page's h1, description and actions. Also sets the document title. */
export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  useDocumentTitle(title)

  return (
    <div
      className={cn(
        'mb-6 flex flex-col gap-4 md:mb-8 md:flex-row md:items-end md:justify-between',
        className,
      )}
    >
      <div className="min-w-0 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">{title}</h1>
        {description && <p className="text-sm text-muted-foreground md:text-base">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
