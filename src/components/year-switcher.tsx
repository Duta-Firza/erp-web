import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface YearSwitcherProps {
  /** The year shown. Undefined while it is not known yet (the buttons wait). */
  year: number | undefined
  onYearChange: (year: number) => void
  min?: number
  max?: number
  /** What the years are of, for the group's accessible name ("Tahun kalender"). */
  label: string
  className?: string
}

/**
 * Steps through years (holiday calendars, later leave balances): previous, the year, next. The
 * buttons are 44 px targets; the year is announced when it changes.
 */
export function YearSwitcher({
  year,
  onYearChange,
  min = 2000,
  max = 2100,
  label,
  className,
}: YearSwitcherProps) {
  const { t } = useTranslation()
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of controls, not a form fieldset.
    <div role="group" aria-label={label} className={cn('flex items-center gap-1', className)}>
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={year === undefined || year <= min}
        onClick={() => year !== undefined && onYearChange(year - 1)}
      >
        <ChevronLeftIcon aria-hidden="true" />
        <span className="sr-only">{t('yearSwitcher.previous')}</span>
      </Button>
      <output
        aria-live="polite"
        className="min-w-16 text-center text-base font-semibold tabular-nums"
      >
        {year ?? '…'}
      </output>
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={year === undefined || year >= max}
        onClick={() => year !== undefined && onYearChange(year + 1)}
      >
        <ChevronRightIcon aria-hidden="true" />
        <span className="sr-only">{t('yearSwitcher.next')}</span>
      </Button>
    </div>
  )
}
