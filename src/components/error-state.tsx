import { TriangleAlertIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { BiloIllustration } from '@/components/bilo/bilo-illustration'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface ErrorStateProps {
  title?: string
  description?: string
  /** Shows a retry button. */
  onRetry?: () => void
  /** The icon instead of BILO, for cards and panels with little room. */
  compact?: boolean
  className?: string
}

/** A failed load, with a way to retry. BILO apologises (pose `error`). Defaults to generic copy. */
export function ErrorState({ title, description, onRetry, compact, className }: ErrorStateProps) {
  const { t } = useTranslation()

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center gap-4 rounded-xl border px-6 text-center',
        compact ? 'py-12' : 'py-10',
        className,
      )}
    >
      {compact ? (
        <div className="flex size-12 items-center justify-center rounded-full bg-destructive/12 text-destructive">
          <TriangleAlertIcon className="size-6" aria-hidden="true" />
        </div>
      ) : (
        <BiloIllustration pose="error" size="sm" />
      )}
      <div className="max-w-sm space-y-1">
        <h2 className="text-base font-semibold">{title ?? t('states.errorTitle')}</h2>
        <p className="text-sm text-pretty text-muted-foreground">
          {description ?? t('states.errorDescription')}
        </p>
      </div>
      {onRetry && (
        <Button type="button" variant="outline" onClick={onRetry}>
          {t('actions.retry')}
        </Button>
      )}
    </div>
  )
}
