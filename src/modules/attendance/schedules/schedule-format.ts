import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import type { ScheduleDay, ScheduleWeek } from '@/api/generated/model'
import { isoWeekdays } from '@/components/weekday-picker'
import { shortTime } from '../dates'

/*
 * How work schedules (ATT-02) read in words: "Sen–Jum · 08:00–17:00", "8 jam", "Libur".
 */

/** "8 jam", "7 jam 30 menit" or "45 menit". */
export function formatDuration(t: TFunction<'attendance'>, minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return t('schedules.duration.minutes', { count: rest })
  if (rest === 0) return t('schedules.duration.hours', { count: hours })
  return t('schedules.duration.hoursMinutes', { hours, minutes: rest })
}

/** What one working day asks: "08:00–17:00", or "8 jam" (with the latest start, if any). */
export function dayTimes(t: TFunction<'attendance'>, day: ScheduleDay): string {
  if (day.start && day.end) return `${shortTime(day.start)}–${shortTime(day.end)}`
  const required = formatDuration(t, day.requiredMinutes ?? 0)
  return day.latestStart
    ? t('schedules.flexibleDayLatest', { required, time: shortTime(day.latestStart) })
    : required
}

/**
 * The middle of a fixed working day, where half a day of leave (ATT-13) moves the start (morning
 * leave) or the end (afternoon leave): start + (end − start) / 2, rounded down to the minute.
 * "08:00"–"17:00" gives "12:30".
 */
export function halfDayMidpoint(start: string, end: string): string {
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
  const from = minutes(start)
  let to = minutes(end)
  if (to <= from) to += 24 * 60
  const middle = (from + Math.floor((to - from) / 2)) % (24 * 60)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(Math.floor(middle / 60))}:${pad(middle % 60)}`
}

/** "Sen", "Sen, Sel" or "Sen–Jum" for a run of consecutive weekdays. */
function runLabel(t: TFunction, run: number[]): string {
  const first = run[0] ?? 1
  const last = run[run.length - 1] ?? first
  const short = (day: number) => t(`weekdays.short.${day as 1 | 2 | 3 | 4 | 5 | 6 | 7}`)
  if (run.length >= 3) return t('weekdays.range', { from: short(first), to: short(last) })
  return run.map(short).join(', ')
}

/**
 * A week in one line: working days with the same times grouped, "Sen–Jum · 08:00–17:00" or
 * "Sen–Jum · 08:00–17:00; Sab · 08:00–12:00". "—" without working days.
 */
export function weekSummary(t: TFunction, ta: TFunction<'attendance'>, week: ScheduleWeek): string {
  const groups = new Map<string, number[]>()
  for (const day of isoWeekdays) {
    const entry = week[String(day) as keyof ScheduleWeek]
    if (!entry.working) continue
    const times = dayTimes(ta, entry)
    groups.set(times, [...(groups.get(times) ?? []), day])
  }
  if (groups.size === 0) return '—'
  return [...groups]
    .map(([times, days]) => {
      const runs: number[][] = []
      for (const day of days) {
        const run = runs[runs.length - 1]
        if (run && run[run.length - 1] === day - 1) run.push(day)
        else runs.push([day])
      }
      return `${runs.map((run) => runLabel(t, run)).join(', ')} · ${times}`
    })
    .join('; ')
}

/** `weekSummary` bound to the current language. */
export function useWeekSummary(): (week: ScheduleWeek) => string {
  const { t } = useTranslation()
  const { t: ta } = useTranslation('attendance')
  return (week) => weekSummary(t, ta, week)
}

/** The ISO weekday key of a schedule week. */
export function weekKey(day: number): keyof ScheduleWeek {
  return String(day) as keyof ScheduleWeek
}
