import { InboxIcon, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { BiloSize } from '@/components/bilo/bilo-illustration'
import { BiloIllustration } from '@/components/bilo/bilo-illustration'
import type { BiloPose } from '@/components/bilo/poses'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  title: string
  description?: string
  /** The icon of the compact form (cards and panels). Ignored when `illustration` is set. */
  icon?: LucideIcon
  /** A BILO pose instead of the icon, for page-level states (BRD-01). */
  illustration?: BiloPose
  /** BILO's size: `md` for page-level empty lists (the default), `sm` for errors and offline. */
  illustrationSize?: BiloSize
  /** Usually one button that creates the first item. */
  action?: ReactNode
  className?: string
}

export function EmptyState({
  title,
  description,
  icon: Icon = InboxIcon,
  illustration,
  illustrationSize = 'md',
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-4 rounded-xl border border-dashed px-6 py-12 text-center',
        illustration && 'py-10',
        className,
      )}
    >
      {illustration ? (
        <BiloIllustration pose={illustration} size={illustrationSize} />
      ) : (
        <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon className="size-6" aria-hidden="true" />
        </div>
      )}
      <div className="max-w-sm space-y-1">
        <h2 className="text-base font-semibold">{title}</h2>
        {description && <p className="text-sm text-pretty text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  )
}
