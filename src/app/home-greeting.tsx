import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useActiveCompany } from '@/app/navigation'
import { BiloGreeting } from '@/components/bilo/bilo-greeting'
import { Button } from '@/components/ui/button'
import { useApprovalsSummary } from '@/modules/approvals/use-approvals-summary'
import { useMe } from '@/modules/iam/session'

export type DayPeriod = 'morning' | 'afternoon' | 'evening' | 'night'

/**
 * The part of the day for the greeting, in the device's local time: pagi from 04:00, siang from
 * 11:00, sore from 15:00 and malam from 18:00 until 03:59.
 */
export function dayPeriod(date: Date): DayPeriod {
  const hour = date.getHours()
  if (hour >= 4 && hour < 11) return 'morning'
  if (hour >= 11 && hour < 15) return 'afternoon'
  if (hour >= 15 && hour < 18) return 'evening'
  return 'night'
}

/** The first word of the full name ("Dewi Lestari" → "Dewi"). */
export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? ''
}

/**
 * How many approvals the context line mentions: only for people who can approve in the company,
 * and only when something is waiting. Zero means the calm line.
 */
export function waitingApprovals(canApprove: boolean, pending: number | undefined): number {
  return canApprove && pending !== undefined && pending > 0 ? pending : 0
}

/**
 * The Home greeting (BRD-01, BRD-02): BILO, "Selamat pagi, Dewi!" and one context line, either
 * the approvals waiting for the person (with a link to the inbox) or a calm wish. The waiting
 * count is the same query as the "Persetujuan" tab's badge, so it costs no extra request.
 */
export function HomeGreeting({ now = new Date() }: { now?: Date }) {
  const { t } = useTranslation()
  const me = useMe()
  const company = useActiveCompany()
  const canApprove = Boolean(company?.canApprove)
  const summary = useApprovalsSummary(canApprove)
  const waiting = waitingApprovals(canApprove, summary.data?.pending)
  const name = firstName(me?.user.fullName ?? '')
  const period = dayPeriod(now)

  return (
    <BiloGreeting
      className="mb-4"
      greeting={t(`pages.home.greeting.${period}`, { name })}
      subline={
        waiting > 0 ? t('pages.home.pendingApprovals', { count: waiting }) : t('pages.home.calm')
      }
      action={
        waiting > 0 && company ? (
          <Button asChild variant="outline" className="w-full sm:w-auto">
            <Link to="/$company/approvals" params={{ company: company.code.toLowerCase() }}>
              {t('pages.home.openApprovals')}
            </Link>
          </Button>
        ) : undefined
      }
    />
  )
}
