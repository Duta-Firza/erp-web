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
  /** A row of badges under the description, for statuses that need their words. */
  meta?: ReactNode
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
  meta,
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
        {meta && <div className="mt-1.5 flex flex-wrap gap-1.5">{meta}</div>}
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

interface ListCheckboxItemProps {
  /** The visible name; also the checkbox's accessible name unless `label` is given. */
  title: string
  description?: string
  leading?: ReactNode
  meta?: ReactNode
  /** The checkbox's accessible name, for example "Pilih Dewi Lestari". */
  label?: string
  checked: boolean
  disabled?: boolean
  onCheckedChange: (checked: boolean) => void
}

/**
 * A row to select in a list's select mode (for example to invite several people): the whole row
 * is the checkbox's label, at least 56 px tall. Disabled rows are dimmed and cannot be picked.
 */
export function ListCheckboxItem({
  title,
  description,
  leading,
  meta,
  label,
  checked,
  disabled = false,
  onCheckedChange,
}: ListCheckboxItemProps) {
  return (
    <li>
      <label
        className={cn(
          'flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors',
          disabled ? 'opacity-60' : 'cursor-pointer hover:bg-accent',
          checked && 'bg-primary/10',
        )}
      >
        <input
          type="checkbox"
          className="size-5 shrink-0 accent-primary"
          aria-label={label}
          checked={checked}
          disabled={disabled}
          onChange={(event) => onCheckedChange(event.target.checked)}
        />
        {leading && (
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-5">
            {leading}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{title}</p>
          {description && <p className="truncate text-sm text-muted-foreground">{description}</p>}
          {meta && <div className="mt-1.5 flex flex-wrap gap-1.5">{meta}</div>}
        </div>
      </label>
    </li>
  )
}
