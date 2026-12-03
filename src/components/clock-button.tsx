import { LoaderCircleIcon, LogInIcon, LogOutIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type ClockKind = 'in' | 'out'
/** `locating`: waiting for the GPS fix. `sending`: the clock event is on its way. */
export type ClockPhase = 'idle' | 'locating' | 'sending'

interface ClockButtonProps {
  kind: ClockKind
  phase?: ClockPhase
  /** For example offline: the reason is shown next to the button, not on it. */
  disabled?: boolean
  onClick: () => void
  /** IDs of the GPS status line or a notice that explains the button. */
  describedBy?: string
  className?: string
}

/**
 * The clock-in or clock-out action of the Today card (ATT-04): one large button, full width and at
 * least 56 px tall at every size. While it locates or sends, it says so and cannot be tapped twice.
 */
export function ClockButton({
  kind,
  phase = 'idle',
  disabled = false,
  onClick,
  describedBy,
  className,
}: ClockButtonProps) {
  const { t } = useTranslation()
  const busy = phase !== 'idle'
  const Icon = busy ? LoaderCircleIcon : kind === 'in' ? LogInIcon : LogOutIcon
  const label =
    phase === 'locating'
      ? t('clockButton.locating')
      : phase === 'sending'
        ? t('clockButton.sending')
        : kind === 'in'
          ? t('clockButton.in')
          : t('clockButton.out')

  return (
    <Button
      type="button"
      size="lg"
      data-kind={kind}
      aria-busy={busy || undefined}
      aria-describedby={describedBy}
      disabled={disabled || busy}
      onClick={onClick}
      className={cn(
        'h-auto min-h-14 w-full rounded-xl px-6 py-3 text-base font-semibold whitespace-normal lg:h-auto lg:min-h-14 lg:text-base',
        className,
      )}
    >
      <Icon className={cn('size-5', busy && 'animate-spin')} aria-hidden="true" />
      {label}
    </Button>
  )
}
