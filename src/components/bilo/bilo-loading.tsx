import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { BiloIllustration } from './bilo-illustration'

interface BiloLoadingProps {
  /** `fullScreen` for the initial app loading, `inline` for a long process inside a page. */
  variant?: 'fullScreen' | 'inline'
  /** Defaults to "Sebentar ya, BILO sedang menyiapkan semuanya." */
  message?: string
  className?: string
}

/**
 * A long wait, with BILO holding a mug (BRD-01). Not for lists (skeletons) or buttons (spinners).
 * The message is announced politely; BILO's bob stops with reduced motion.
 */
export function BiloLoading({ variant = 'inline', message, className }: BiloLoadingProps) {
  const { t } = useTranslation()
  const content = (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center gap-4 text-center',
        variant === 'inline' && 'py-10',
        variant === 'inline' && className,
      )}
    >
      <BiloIllustration pose="loading" size={variant === 'fullScreen' ? 'md' : 'sm'} />
      <p className="max-w-xs text-sm text-pretty text-muted-foreground">
        {message ?? t('bilo.loading')}
      </p>
    </div>
  )
  if (variant === 'inline') return content
  return (
    <main
      className={cn(
        'flex min-h-dvh flex-col items-center justify-center bg-background px-page pt-(--safe-top) pb-(--safe-bottom)',
        className,
      )}
    >
      {content}
    </main>
  )
}
