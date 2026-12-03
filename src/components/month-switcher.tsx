import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { formatLocale } from '@/lib/format'
import { cn } from '@/lib/utils'

/** The month `delta` months from `month` (`YYYY-MM`). */
function shift(month: string, delta: number): string {
  const [year, index] = month.split('-').map(Number)
  return new Date(Date.UTC(year ?? 2000, (index ?? 1) - 1 + delta, 1)).toISOString().slice(0, 7)
}

interface MonthSwitcherProps {
  /** `YYYY-MM`, or undefined while it is not known yet (the buttons wait). */
  month: string | undefined
  onMonthChange: (month: string) => void
  /** The first month that can be shown (for example the employment's first month). */
  min?: string
  /** The last month that can be shown (for example the current month). */
  max?: string
  /** What the months are of, for the group's accessible name ("Bulan absensi"). */
  label: string
  className?: string
}

/**
 * Steps through months (attendance history): previous, "Desember 2026", next. The buttons are
 * 44 px targets and stop at `min` and `max`; the month is announced when it changes.
 */
export function MonthSwitcher({
  month,
  onMonthChange,
  min,
  max,
  label,
  className,
}: MonthSwitcherProps) {
  const { t, i18n } = useTranslation()
  const name = month
    ? new Intl.DateTimeFormat(formatLocale(i18n.resolvedLanguage ?? 'id'), {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(`${month}-01T00:00:00Z`))
    : '…'
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of controls, not a form fieldset.
    <div role="group" aria-label={label} className={cn('flex items-center gap-1', className)}>
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={!month || (min !== undefined && month <= min)}
        onClick={() => month && onMonthChange(shift(month, -1))}
      >
        <ChevronLeftIcon aria-hidden="true" />
        <span className="sr-only">{t('monthSwitcher.previous')}</span>
      </Button>
      <output aria-live="polite" className="min-w-36 text-center text-base font-semibold">
        {name}
      </output>
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={!month || (max !== undefined && month >= max)}
        onClick={() => month && onMonthChange(shift(month, 1))}
      >
        <ChevronRightIcon aria-hidden="true" />
        <span className="sr-only">{t('monthSwitcher.next')}</span>
      </Button>
    </div>
  )
}
