import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { BiloIllustration } from './bilo-illustration'
import type { BiloPose } from './poses'

interface BiloGreetingProps {
  /** For example "Selamat pagi, Dewi!" (time of day and first name). */
  greeting: string
  /** One context line, for example the approvals waiting. */
  subline?: string
  /** One optional action, such as a link to the approvals inbox. */
  action?: ReactNode
  pose?: BiloPose
  className?: string
}

/**
 * The Home greeting (BRD-01): a small BILO, the greeting, one context line and an optional action.
 * The page keeps its own h1; the greeting is a paragraph.
 */
export function BiloGreeting({
  greeting,
  subline,
  action,
  pose = 'welcome',
  className,
}: BiloGreetingProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:flex-row sm:items-center',
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <BiloIllustration pose={pose} size="sm" />
        <div className="min-w-0 space-y-1">
          <p className="text-lg font-semibold tracking-tight text-balance">{greeting}</p>
          {subline && <p className="text-sm text-pretty text-muted-foreground">{subline}</p>}
        </div>
      </div>
      {action && <div className="shrink-0 sm:ml-auto">{action}</div>}
    </div>
  )
}
