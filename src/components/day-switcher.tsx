import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { formatLocale } from '@/lib/format'
import { cn } from '@/lib/utils'

function shift(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + delta)
  return date.toISOString().slice(0, 10)
}

interface DaySwitcherProps {
  /** `YYYY-MM-DD`, or undefined while it is not known yet. */
  day: string | undefined
  onDayChange: (day: string) => void
  /**
   * The last day that can be shown, usually today; "Hari ini" jumps to it. Undefined while it is
   * not known yet (it may depend on a response): the controls wait for it.
   */
  max: string | undefined
  label: string
  className?: string
}

/**
 * Steps through days (the team's attendance): previous, "Kamis, 3 Des 2026", next, and "Hari ini"
 * when another day is shown. 44 px targets; the day is announced when it changes.
 */
export function DaySwitcher({ day, onDayChange, max, label, className }: DaySwitcherProps) {
  const { t, i18n } = useTranslation()
  const name = day
    ? new Intl.DateTimeFormat(formatLocale(i18n.resolvedLanguage ?? 'id'), {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(`${day}T00:00:00Z`))
    : '…'
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of controls, not a form fieldset.
    <div
      role="group"
      aria-label={label}
      className={cn('flex flex-wrap items-center gap-1', className)}
    >
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={!day}
        onClick={() => day && onDayChange(shift(day, -1))}
      >
        <ChevronLeftIcon aria-hidden="true" />
        <span className="sr-only">{t('daySwitcher.previous')}</span>
      </Button>
      <output aria-live="polite" className="min-w-36 text-center text-base font-semibold">
        {name}
      </output>
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={!day || !max || day >= max}
        onClick={() => day && onDayChange(shift(day, 1))}
      >
        <ChevronRightIcon aria-hidden="true" />
        <span className="sr-only">{t('daySwitcher.next')}</span>
      </Button>
      {day && max && day < max && (
        <Button type="button" variant="ghost" onClick={() => onDayChange(max)}>
          {t('daySwitcher.today')}
        </Button>
      )}
    </div>
  )
}
