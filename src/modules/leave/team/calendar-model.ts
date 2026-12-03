import type { LeaveCalendar, LeaveCalendarDaysItemEntriesItem } from '@/api/generated/model'

/*
 * The team leave calendar (LEV-07) as weeks and months: Monday-first dates, the people off per
 * day, and one row per person off in a week. Pure functions, unit tested.
 */

export type CalendarEntry = LeaveCalendarDaysItemEntriesItem

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

/** ISO weekday, Monday 1 to Sunday 7. */
function isoWeekday(date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return day === 0 ? 7 : day
}

/** The Monday of a date's week. */
export function weekStart(date: string): string {
  return addDays(date, 1 - isoWeekday(date))
}

/** The seven dates of a date's week, Monday first. */
export function weekDates(date: string): string[] {
  const monday = weekStart(date)
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index))
}

/** The same weekday a number of weeks away. */
export function shiftWeeks(date: string, weeks: number): string {
  return addDays(date, weeks * 7)
}

/** `YYYY-MM` of a date, and the month a number of months away. */
export function shiftMonth(month: string, months: number): string {
  const [year = 2000, index = 1] = month.split('-').map(Number)
  const value = new Date(Date.UTC(year, index - 1 + months, 1))
  return value.toISOString().slice(0, 7)
}

/**
 * The dates of a month as a Monday-first grid (weeks of seven), from the Monday on or before the
 * 1st to the Sunday on or after the last day: at most 42 days, the API's limit.
 */
export function monthGridDates(month: string): string[] {
  const first = `${month}-01`
  const [year = 2000, index = 1] = month.split('-').map(Number)
  const last = new Date(Date.UTC(year, index, 0)).toISOString().slice(0, 10)
  const from = weekStart(first)
  const to = addDays(weekStart(last), 6)
  const dates: string[] = []
  for (let date = from; date <= to; date = addDays(date, 1)) dates.push(date)
  return dates
}

/** The people off on each date of the response. */
export function entriesByDate(calendar: LeaveCalendar | undefined): Map<string, CalendarEntry[]> {
  const byDate = new Map<string, CalendarEntry[]>()
  for (const day of calendar?.days ?? []) {
    byDate.set(
      day.date,
      [...day.entries].sort((a, b) => a.employee.fullName.localeCompare(b.employee.fullName)),
    )
  }
  return byDate
}

/** The holiday names by date. */
export function holidaysByDate(calendar: LeaveCalendar | undefined): Map<string, string> {
  return new Map((calendar?.holidays ?? []).map((holiday) => [holiday.date, holiday.name]))
}

export interface WeekRow {
  employee: CalendarEntry['employee']
  /** The entry on each date of the week the person is off. */
  days: Map<string, CalendarEntry>
}

/** One row per person off in the week, by name, with their entry on each date they are off. */
export function weekRows(calendar: LeaveCalendar | undefined, dates: readonly string[]): WeekRow[] {
  const rows = new Map<string, WeekRow>()
  const inWeek = new Set(dates)
  for (const day of calendar?.days ?? []) {
    if (!inWeek.has(day.date)) continue
    for (const entry of day.entries) {
      const row = rows.get(entry.employee.id) ?? { employee: entry.employee, days: new Map() }
      row.days.set(day.date, entry)
      rows.set(entry.employee.id, row)
    }
  }
  return [...rows.values()].sort((a, b) => a.employee.fullName.localeCompare(b.employee.fullName))
}
