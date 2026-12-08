import { type ReactNode, useId } from 'react'
import { cn } from '@/lib/utils'
import { BiloIllustration } from './bilo-illustration'

interface BiloSuccessProps {
  title: string
  description?: ReactNode
  /** Usually one primary button, plus a secondary one. */
  actions?: ReactNode
  className?: string
}

/**
 * A result moment (BRD-01): an import finished, a bulk approval summary, an account activated.
 * BILO celebrates (pose `happy`, `md`) above the title.
 */
export function BiloSuccess({ title, description, actions, className }: BiloSuccessProps) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className={cn('flex flex-col items-center gap-4 px-6 py-10 text-center', className)}
    >
      <BiloIllustration pose="happy" size="md" />
      <div className="max-w-sm space-y-1">
        <h2 id={titleId} className="text-xl font-semibold tracking-tight text-balance">
          {title}
        </h2>
        {description && (
          <div className="text-sm text-pretty text-muted-foreground">{description}</div>
        )}
      </div>
      {actions && <div className="flex flex-wrap justify-center gap-2">{actions}</div>}
    </section>
  )
}
