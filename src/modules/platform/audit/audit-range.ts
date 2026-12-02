/*
 * The date filter of the audit viewers (PLT-01). Dates are calendar days in the viewer's timezone:
 * `from` starts at local midnight and `to` includes the whole day (the API's `to` is exclusive).
 * Without dates the API shows the last 30 days; the range may span at most 1 year.
 */

const DAY_MS = 24 * 60 * 60 * 1000
export const DEFAULT_RANGE_DAYS = 30
export const MAX_RANGE_MS = 366 * DAY_MS

/** `YYYY-MM-DD` of a date in the viewer's timezone. */
export function toDateInput(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function isDateInput(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value))
  )
}

function localMidnight(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year ?? 1970, (month ?? 1) - 1, date ?? 1)
}

/** The dates shown in the filter: the chosen ones, or the last 30 days. */
export function displayedRange(from: string | undefined, to: string | undefined, now = new Date()) {
  const end = to ?? toDateInput(now)
  const start =
    from ?? toDateInput(new Date(localMidnight(end).getTime() - DEFAULT_RANGE_DAYS * DAY_MS))
  return { from: start, to: end }
}

export type RangeProblem = 'invalid' | 'tooLong'

/**
 * The API's `from` (inclusive) and `to` (exclusive) instants for the chosen days, or the problem
 * with them. Missing days are left to the API's defaults.
 */
export function rangeQuery(
  from: string | undefined,
  to: string | undefined,
): { from?: string; to?: string; problem?: RangeProblem } {
  const start = from ? localMidnight(from) : undefined
  const end = to ? new Date(localMidnight(to).getTime() + DAY_MS) : undefined
  if (start && end) {
    if (start.getTime() >= end.getTime()) return { problem: 'invalid' }
    if (end.getTime() - start.getTime() > MAX_RANGE_MS) return { problem: 'tooLong' }
  }
  if (start && !end && Date.now() - start.getTime() > MAX_RANGE_MS) return { problem: 'tooLong' }
  return { from: start?.toISOString(), to: end?.toISOString() }
}

/** "5 menit yang lalu", in the UI language. */
export function relativeTime(iso: string, locale: string, now = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000)
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ['second', 60],
    ['minute', 60],
    ['hour', 24],
    ['day', 30],
    ['month', 12],
  ]
  let value = seconds
  for (const [unit, size] of steps) {
    if (Math.abs(value) < size) return format.format(value, unit)
    value = Math.round(value / size)
  }
  return format.format(value, 'year')
}

/** The viewer's timezone, as an IANA name and its short label (for example "WIB"). */
export function viewerTimeZone(locale: string): { name: string; short: string } {
  const name = Intl.DateTimeFormat().resolvedOptions().timeZone
  const short =
    new Intl.DateTimeFormat(locale, { timeZoneName: 'short' })
      .formatToParts(new Date())
      .find((part) => part.type === 'timeZoneName')?.value ?? name
  return { name, short }
}
