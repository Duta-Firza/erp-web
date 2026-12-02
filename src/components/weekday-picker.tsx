import { CheckIcon } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

/** ISO weekdays: 1 = Monday … 7 = Sunday. */
export const isoWeekdays = [1, 2, 3, 4, 5, 6, 7] as const
export type IsoWeekday = (typeof isoWeekdays)[number]

interface WeekdayPickerProps {
  /** The group's visible legend. */
  label: string
  /** Help text under the chips. */
  description?: string
  /** Validation message, attached to the group. */
  error?: string
  /** The selected ISO weekdays. */
  value: readonly number[]
  onChange: (value: IsoWeekday[]) => void
  disabled?: boolean
  className?: string
}

/**
 * Weekday toggle chips on native checkboxes (each chip is a 44 px target; Space toggles it). The
 * value is always sorted Monday to Sunday. Four chips per row on phones, all seven from 640 px.
 */
export function WeekdayPicker({
  label,
  description,
  error,
  value,
  onChange,
  disabled,
  className,
}: WeekdayPickerProps) {
  const { t } = useTranslation()
  const id = useId()
  const descriptionId = description ? `${id}-description` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [descriptionId, errorId].filter(Boolean).join(' ') || undefined

  const toggle = (day: IsoWeekday, checked: boolean) => {
    const next = new Set(value)
    if (checked) next.add(day)
    else next.delete(day)
    onChange(isoWeekdays.filter((candidate) => next.has(candidate)))
  }

  return (
    <fieldset
      className={cn('grid min-w-0 gap-2', className)}
      aria-describedby={describedBy}
      aria-invalid={error ? true : undefined}
      disabled={disabled}
      data-invalid={error ? true : undefined}
    >
      <legend className="mb-2 text-sm leading-none font-medium">{label}</legend>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {isoWeekdays.map((day) => {
          const checked = value.includes(day)
          return (
            <label
              key={day}
              className={cn(
                'relative flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-md border px-2 text-sm font-medium transition-colors select-none lg:min-h-10',
                'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
                'has-disabled:cursor-not-allowed has-disabled:opacity-60',
                checked
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-input text-foreground hover:bg-accent',
                error && !checked && 'border-destructive',
              )}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={checked}
                onChange={(event) => toggle(day, event.target.checked)}
              />
              {checked && <CheckIcon className="size-4 shrink-0" aria-hidden="true" />}
              <span aria-hidden="true">{t(`weekdays.short.${day}`)}</span>
              <span className="sr-only">{t(`weekdays.long.${day}`)}</span>
            </label>
          )
        })}
      </div>
      {description && (
        <p id={descriptionId} className="text-sm text-muted-foreground">
          {description}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}

/** "Senin–Jumat", "Senin, Rabu, Jumat" or similar, for read-only summaries. */
export function useWeekdaySummary(): (days: readonly number[]) => string {
  const { t } = useTranslation()
  return (days) => {
    const sorted = isoWeekdays.filter((day) => days.includes(day))
    if (sorted.length === 0) return '—'
    const first = sorted[0]
    const last = sorted[sorted.length - 1]
    const consecutive =
      sorted.length > 2 &&
      first !== undefined &&
      last !== undefined &&
      last - first === sorted.length - 1
    if (consecutive) {
      return t('weekdays.range', {
        from: t(`weekdays.long.${first}`),
        to: t(`weekdays.long.${last}`),
      })
    }
    return sorted.map((day) => t(`weekdays.long.${day}`)).join(', ')
  }
}
