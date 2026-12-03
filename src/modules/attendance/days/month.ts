/*
 * Months for the attendance views (ATT-08): `YYYY-MM` strings, the calendar grid and durations.
 * Dates are calendar dates, handled in UTC so no timezone shifts them.
 */

/** The month (`YYYY-MM`) of a date in an IANA timezone. */
export function monthIn(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit' })
    .format(now)
    .slice(0, 7)
}

/** The month `delta` months from `month` (`YYYY-MM`). */
export function shiftMonth(month: string, delta: number): string {
  const [year, monthIndex] = month.split('-').map(Number)
  const date = new Date(Date.UTC(year ?? 2000, (monthIndex ?? 1) - 1 + delta, 1))
  return date.toISOString().slice(0, 7)
}

/** Whether a string is a valid `YYYY-MM`. */
export function isMonth(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

/**
 * The weeks of a month for a calendar that starts on Monday: rows of seven cells, each a date
 * (`YYYY-MM-DD`) or `null` for the leading and trailing days of the neighbouring months.
 */
export function monthGrid(month: string): (string | null)[][] {
  const [year, monthIndex] = month.split('-').map(Number)
  const first = new Date(Date.UTC(year ?? 2000, (monthIndex ?? 1) - 1, 1))
  const daysInMonth = new Date(Date.UTC(year ?? 2000, monthIndex ?? 1, 0)).getUTCDate()
  // getUTCDay: 0 = Sunday. Monday-first offset: Monday 0 … Sunday 6.
  const leading = (first.getUTCDay() + 6) % 7
  const cells: (string | null)[] = Array.from({ length: leading }, () => null)
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(`${month}-${String(day).padStart(2, '0')}`)
  }
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks: (string | null)[][] = []
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7))
  return weeks
}

/** Hours and minutes of a duration in minutes: `{ hours: 152, minutes: 30 }`. */
export function splitMinutes(total: number): { hours: number; minutes: number } {
  const safe = Math.max(0, Math.floor(total))
  return { hours: Math.floor(safe / 60), minutes: safe % 60 }
}
