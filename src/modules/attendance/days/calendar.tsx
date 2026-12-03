import { useTranslation } from 'react-i18next'
import type { AttendanceDay, AttendanceDayStatus } from '@/api/generated/model'
import { isoWeekdays } from '@/components/weekday-picker'
import { cn } from '@/lib/utils'
import { formatLongDay, formatMonth } from '../dates'
import { HalfLeaveMarker, isHalfLeave, legendStatuses, StatusDot, useLeaveWords } from './day-parts'
import { monthGrid } from './month'

interface AttendanceCalendarProps {
  /** `YYYY-MM`. */
  month: string
  days: readonly AttendanceDay[]
  /** Today in the days' timezone (`YYYY-MM-DD`), outlined. */
  today: string
  /** The day whose detail is open. */
  selected?: string
  onSelect: (date: string) => void
}

/**
 * The dot a day shows: its status, or for days to come the plan (approved leave, a holiday or a
 * day off).
 */
function dotOf(day: AttendanceDay | undefined): AttendanceDayStatus | undefined {
  if (!day) return undefined
  if (day.status) return day.status
  if (day.leave?.portion === 'full') return 'on_leave'
  if (day.holiday && day.workingDay) return 'holiday'
  if (!day.workingDay) return 'day_off'
  return undefined
}

/**
 * A month as a calendar (ATT-08): weeks from Monday, a status dot per day, today outlined, holiday
 * names from 768 px (and in a list under the grid on phones). Seven columns fit 360 px.
 */
export function AttendanceCalendar({
  month,
  days,
  today,
  selected,
  onSelect,
}: AttendanceCalendarProps) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const leaveWords = useLeaveWords()
  const byDate = new Map(days.map((day) => [day.date, day]))
  const holidays = days.filter((day) => day.holiday)

  const nameOf = (date: string, day: AttendanceDay | undefined) => {
    const dot = dotOf(day)
    const parts = [formatLongDay(date, language)]
    const status = day?.status ?? (dot === 'on_leave' ? dot : undefined)
    if (status) parts.push(t(`days.status.${status}`))
    else if (day?.holiday) parts.push(t('today.holiday', { name: day.holiday.name }))
    else if (dot === 'day_off') parts.push(t('days.status.day_off'))
    if (day?.leave) parts.push(leaveWords(day.leave))
    if (date === today) parts.push(t('days.today'))
    return parts.join(', ')
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <div aria-hidden="true" className="grid grid-cols-7 gap-1 text-center">
          {isoWeekdays.map((weekday) => (
            <span key={weekday} className="text-xs font-medium text-muted-foreground">
              {tc(`weekdays.short.${weekday}`)}
            </span>
          ))}
        </div>
        <ul
          aria-label={t('days.calendarLabel', { month: formatMonth(month, language) })}
          className="grid grid-cols-7 gap-1"
        >
          {monthGrid(month)
            .flat()
            .map((date, index) => {
              if (!date) {
                // biome-ignore lint/suspicious/noArrayIndexKey: empty cells have nothing else to key by
                return <li key={`empty-${index}`} aria-hidden="true" />
              }
              const day = byDate.get(date)
              const dot = dotOf(day)
              const number = Number(date.slice(8))
              const cellClass = cn(
                'flex min-h-11 w-full min-w-0 flex-col items-center gap-1 rounded-md border px-0.5 py-1.5 text-sm tabular-nums md:min-h-16 md:items-start md:px-2',
                date === today ? 'border-primary' : 'border-transparent',
              )
              return (
                <li key={date} className="min-w-0">
                  {day ? (
                    <button
                      type="button"
                      aria-pressed={selected === date}
                      onClick={() => onSelect(date)}
                      className={cn(
                        cellClass,
                        'transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
                        selected === date && 'bg-primary/10',
                      )}
                    >
                      {/* The name comes from the full text below; the visible parts repeat it. */}
                      <span
                        aria-hidden="true"
                        className={cn('font-medium', date === today && 'text-primary')}
                      >
                        {number}
                      </span>
                      <span className="flex items-center gap-0.5">
                        {dot ? <StatusDot status={dot} /> : <span className="size-2.5" />}
                        {isHalfLeave(day.leave) && <HalfLeaveMarker />}
                      </span>
                      {day.holiday && (
                        <span
                          aria-hidden="true"
                          className="hidden w-full truncate text-left text-xs text-muted-foreground md:block"
                        >
                          {day.holiday.name}
                        </span>
                      )}
                      <span className="sr-only">{nameOf(date, day)}</span>
                    </button>
                  ) : (
                    <div className={cn(cellClass, 'text-muted-foreground')}>
                      <span aria-hidden="true">{number}</span>
                      <span className="sr-only">{nameOf(date, day)}</span>
                    </div>
                  )}
                </li>
              )
            })}
        </ul>
      </div>

      <ul aria-label={t('days.legend')} className="flex flex-wrap gap-x-4 gap-y-2">
        {legendStatuses.map((status) => (
          <li key={status} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <StatusDot status={status} />
            {t(`days.status.${status}`)}
          </li>
        ))}
        <li className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <HalfLeaveMarker />
          {t('days.leave.half')}
        </li>
      </ul>

      {holidays.length > 0 && (
        <section aria-labelledby={`${month}-holidays`} className="grid gap-1.5 md:hidden">
          <h3 id={`${month}-holidays`} className="text-sm font-semibold">
            {t('days.holidaysThisMonth')}
          </h3>
          <ul className="grid gap-1 text-sm">
            {holidays.map((day) => (
              <li key={day.date} className="flex gap-2">
                <span className="w-14 shrink-0 text-muted-foreground tabular-nums">
                  {new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'id-ID', {
                    day: 'numeric',
                    month: 'short',
                    timeZone: 'UTC',
                  }).format(new Date(`${day.date}T00:00:00Z`))}
                </span>
                <span className="min-w-0 text-pretty">{day.holiday?.name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
