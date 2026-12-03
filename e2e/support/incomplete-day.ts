import { jakartaToday } from './mock-days'

/**
 * The latest past incomplete day of the day fixtures: the 5th of a month on a weekday (ATT-07),
 * with the month around it as a report period.
 */
export function latestIncompleteDay(): { date: string; month: string; from: string; to: string } {
  const today = jakartaToday()
  const [year = 2000, month = 1] = today.split('-').map(Number)
  for (let back = 0; back < 12; back += 1) {
    const first = new Date(Date.UTC(year, month - 1 - back, 1))
    const fifth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 5))
    const date = fifth.toISOString().slice(0, 10)
    const weekday = fifth.getUTCDay()
    if (date >= today || weekday === 0 || weekday === 6) continue
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0))
    return {
      date,
      month: date.slice(0, 7),
      from: first.toISOString().slice(0, 10),
      to: last.toISOString().slice(0, 10),
    }
  }
  throw new Error('No incomplete day in the last year')
}
