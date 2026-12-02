import { Link, type LinkProps } from '@tanstack/react-router'
import { ChevronRightIcon } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** A card-style list. On mobile, collections render as lists like this, never as tables. */
export function List({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      className={cn(
        'divide-y overflow-hidden rounded-xl border bg-card text-card-foreground',
        className,
      )}
      {...props}
    />
  )
}

interface ListItemProps {
  title: string
  description?: string
  /** An icon or avatar. */
  leading?: ReactNode
  /** For example a StatusBadge. */
  trailing?: ReactNode
  /** Makes the row a link. */
  to?: LinkProps['to']
  /** Route params for `to`, for example `{ companyId }`. */
  params?: LinkProps['params']
  /** Makes the row a button. */
  onClick?: () => void
  /** Let the description wrap instead of truncating it (for messages that must be read in full). */
  wrapDescription?: boolean
  /** Let the title wrap instead of truncating it (for sentences, such as audit entries). */
  wrapTitle?: boolean
  className?: string
}

/** One row: leading icon, title, meta line, trailing status. At least 56px tall. */
export function ListItem({
  title,
  description,
  leading,
  trailing,
  to,
  params,
  onClick,
  wrapDescription = false,
  wrapTitle = false,
  className,
}: ListItemProps) {
  const interactive = Boolean(to ?? onClick)
  const rowClassName = cn(
    'flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left',
    interactive && 'transition-colors hover:bg-accent focus-visible:outline-offset-[-2px]',
    className,
  )
  const content = (
    <>
      {leading && (
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-5">
          {leading}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm font-medium', wrapTitle ? 'text-pretty' : 'truncate')}>{title}</p>
        {description && (
          <p
            className={cn(
              'text-sm text-muted-foreground',
              wrapDescription ? 'text-pretty' : 'truncate',
            )}
          >
            {description}
          </p>
        )}
      </div>
      {trailing && <div className="shrink-0">{trailing}</div>}
      {interactive && (
        <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      )}
    </>
  )

  return (
    <li>
      {to ? (
        <Link to={to} params={params} className={rowClassName}>
          {content}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={rowClassName}>
          {content}
        </button>
      ) : (
        <div className={rowClassName}>{content}</div>
      )}
    </li>
  )
}
