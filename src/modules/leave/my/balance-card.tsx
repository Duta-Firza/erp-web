import { Link } from '@tanstack/react-router'
import { CalendarClockIcon, ChevronRightIcon, FlameIcon, LockIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { LeaveBalance } from '@/api/generated/model'
import { cn } from '@/lib/utils'
import { formatDay } from '@/modules/people/dates'
import { formatDays, LeaveColorDot } from '../leave-parts'

/** The lines of a balance card (LEV-06), in order; each says one thing. */
export interface BalanceLine {
  id: 'entitlement' | 'expiring' | 'nextGrant' | 'eligibleFrom' | 'nextYear'
  text: string
  tone?: 'warning'
}

/**
 * What a balance card says besides the available days: the year's entitlement and carry-over,
 * days that expire soon, the next grant, the eligibility date before it, and leave already
 * scheduled in the next leave year.
 */
export function useBalanceLines(): (balance: LeaveBalance, today: string) => BalanceLine[] {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const days = (value: number) => formatDays(value, language)
  return (balance, today) => {
    const lines: BalanceLine[] = []
    const year = balance.period.start.slice(0, 4)
    const entitlement = t('my.entitlement', { year, days: days(balance.entitled) })
    const carried =
      balance.carriedIn !== 0
        ? balance.carriedExpiresOn
          ? t('my.carriedUntil', {
              days: days(balance.carriedIn),
              date: formatDay(balance.carriedExpiresOn, language),
            })
          : t('my.carried', { days: days(balance.carriedIn) })
        : undefined
    lines.push({
      id: 'entitlement',
      text: carried ? `${entitlement} · ${carried}` : entitlement,
    })
    if (balance.expiringDays > 0 && balance.carriedExpiresOn) {
      lines.push({
        id: 'expiring',
        text: t('my.expiring', {
          days: days(balance.expiringDays),
          date: formatDay(balance.carriedExpiresOn, language),
        }),
        tone: 'warning',
      })
    }
    if (balance.eligibleFrom > today) {
      lines.push({
        id: 'eligibleFrom',
        text: t('my.eligibleFrom', { date: formatDay(balance.eligibleFrom, language) }),
      })
    } else if (balance.nextGrant) {
      lines.push({
        id: 'nextGrant',
        text: t('my.nextGrant', {
          days: days(balance.nextGrant.days),
          date: formatDay(balance.nextGrant.date, language),
        }),
      })
    }
    if (balance.nextPeriodScheduled > 0) {
      lines.push({
        id: 'nextYear',
        text: t('my.nextYear', { days: days(balance.nextPeriodScheduled) }),
      })
    }
    return lines
  }
}

const lineIcons = {
  expiring: FlameIcon,
  eligibleFrom: LockIcon,
  nextGrant: CalendarClockIcon,
} as const

interface BalanceCardProps {
  balance: LeaveBalance
  today: string
  /** The company code for the link to the balance detail. */
  code: string
}

/**
 * One tracked leave type's balance (LEV-06): the available days in large type, the balance and
 * pending days, then the lines from `useBalanceLines`. The card opens the balance detail.
 */
export function BalanceCard({ balance, today, code }: BalanceCardProps) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const lines = useBalanceLines()(balance, today)
  const available = formatDays(balance.available, language)
  return (
    <Link
      to="/$company/leave/balances/$leaveTypeId"
      params={{ company: code, leaveTypeId: balance.leaveType.id }}
      search={{ period: balance.period.start }}
      className="group grid h-full min-w-0 content-start gap-2 rounded-xl border bg-card p-4 shadow-xs transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
          <LeaveColorDot color={balance.leaveType.color} />
          <span className="truncate">{balance.leaveType.name}</span>
        </span>
        <ChevronRightIcon
          className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </div>
      <p
        className={cn(
          'text-2xl font-semibold tracking-tight tabular-nums',
          balance.available < 0 && 'text-destructive',
        )}
      >
        {t('my.available', { count: balance.available, days: available })}
      </p>
      <p className="text-sm text-muted-foreground tabular-nums">
        {t('my.balancePending', {
          balance: formatDays(balance.balance, language),
          pending: formatDays(balance.pending, language),
        })}
      </p>
      <ul className="grid gap-1 text-sm">
        {lines.map((line) => {
          const Icon = line.id in lineIcons ? lineIcons[line.id as keyof typeof lineIcons] : null
          return (
            <li
              key={line.id}
              className={cn(
                'flex items-start gap-1.5 text-pretty',
                line.tone === 'warning' ? 'font-medium text-warning' : 'text-muted-foreground',
              )}
            >
              {Icon && <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
              <span>{line.text}</span>
            </li>
          )
        })}
      </ul>
    </Link>
  )
}
