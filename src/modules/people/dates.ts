import { useGetCompany } from '@/api/generated/endpoints/company/company'
import type { Timezone } from '@/api/generated/model'
import { useActiveCompany } from '@/app/navigation'
import { formatDate } from '@/lib/format'
import { useCan } from '@/modules/iam/permissions'

/** Today as `YYYY-MM-DD` in an IANA timezone (the company's, for employment dates). */
export function todayIn(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/** A calendar date (`YYYY-MM-DD`) for display, without any timezone shift. */
export function formatDay(day: string, language: string): string {
  return formatDate(`${day}T00:00:00Z`, language, 'UTC')
}

/** Whether a `YYYY-MM-DD` string is a real calendar date. */
export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/**
 * The active company's timezone (employment dates are company-local), Jakarta until it loads.
 * Only holders of `org.company.read` may read the company: others get Jakarta, without a request
 * that would be refused. Views for other people (the team, ATT-09) use their response's timezone.
 */
export function useCompanyTimezone(): Timezone {
  const active = useActiveCompany()
  const can = useCan()
  const readable = Boolean(active && can('org.company.read', active.id))
  const company = useGetCompany({ query: { enabled: readable } })
  return company.data?.defaultTimezone ?? 'Asia/Jakarta'
}
