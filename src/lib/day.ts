/**
 * Whether a `YYYY-MM-DD` string is a real calendar date. A pure helper with no imports, so route
 * search validation can use it without pulling hooks into the entry chunk (OPS-07).
 */
export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}
