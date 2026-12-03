import { useTranslation } from 'react-i18next'
import { formatLocale } from '@/lib/format'
import { cn } from '@/lib/utils'

interface DateChipProps {
  /** A calendar date, `YYYY-MM-DD`. */
  date: string
  /** Dimmed, for example for a holiday the company works on or an archived one. */
  muted?: boolean
  className?: string
}

/**
 * A calendar date as a small tile: the day of the month over the short weekday ("1" / "Jum").
 * Decorative: the row it leads always says the full date in words for screen readers.
 */
export function DateChip({ date, muted = false, className }: DateChipProps) {
  const { i18n } = useTranslation()
  const value = new Date(`${date}T00:00:00Z`)
  const weekday = new Intl.DateTimeFormat(formatLocale(i18n.resolvedLanguage ?? 'id'), {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(value)
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex size-12 shrink-0 flex-col items-center justify-center rounded-lg bg-primary/10 text-primary',
        muted && 'bg-muted text-muted-foreground',
        className,
      )}
    >
      <span className="text-base leading-none font-semibold tabular-nums">
        {value.getUTCDate()}
      </span>
      <span className="mt-1 text-xs leading-none">{weekday}</span>
    </div>
  )
}
