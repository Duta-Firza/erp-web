import { Link, type LinkProps } from '@tanstack/react-router'
import { ArrowLeftIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { BrandMark } from '@/components/brand-mark'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface TopAppBarProps {
  /** Shown next to the back arrow on detail pages. Top-level pages show the app identity. */
  title?: string
  /** Makes this a detail-page bar with a back arrow to this route. */
  backTo?: LinkProps['to']
  /** Trailing actions, for example notifications and the avatar (later). */
  actions?: ReactNode
  /** Replaces the app mark and name on top-level pages, for example with the company switcher. */
  identity?: ReactNode
  className?: string
}

/** Mobile top app bar (< 768px). On larger screens the sidebar carries the app identity. */
export function TopAppBar({ title, backTo, actions, identity, className }: TopAppBarProps) {
  const { t } = useTranslation()

  return (
    <header
      data-sticky-header=""
      className={cn(
        'sticky top-0 z-30 border-b bg-background/95 pt-(--safe-top) backdrop-blur supports-backdrop-filter:bg-background/85 md:hidden print:hidden',
        className,
      )}
    >
      <div className="flex h-(--app-bar-height) items-center gap-2 px-page">
        {backTo ? (
          <>
            <Button variant="ghost" size="icon" className="-ml-3" asChild>
              <Link to={backTo} aria-label={t('actions.back')}>
                <ArrowLeftIcon className="size-5" />
              </Link>
            </Button>
            <span className="min-w-0 flex-1 truncate text-base font-semibold">{title}</span>
          </>
        ) : identity ? (
          <div className="flex min-w-0 flex-1 items-center">{identity}</div>
        ) : (
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <BrandMark className="size-7" />
            <span className="truncate text-base font-semibold">{title ?? t('app.name')}</span>
          </span>
        )}
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
    </header>
  )
}
