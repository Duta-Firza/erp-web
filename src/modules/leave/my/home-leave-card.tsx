import { Link } from '@tanstack/react-router'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useListMyLeaveBalances } from '@/api/generated/endpoints/leave/leave'
import type { LeaveBalance } from '@/api/generated/model'
import { useActiveCompany } from '@/app/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useOnlineStatus } from '@/lib/use-online-status'
import { cn } from '@/lib/utils'
import { formatDays, LeaveColorDot } from '../leave-parts'

/** The main tracked type: annual leave when there is one, else the first. */
export function mainBalance(balances: readonly LeaveBalance[]): LeaveBalance | undefined {
  return balances.find((item) => item.leaveType.category === 'annual') ?? balances[0]
}

/**
 * The leave card on Home (LEV-06): the main tracked type's available days, the days waiting for
 * approval, "Ajukan cuti" and "Lihat cuti saya". The way into "Cuti" on phones, where the tab bar
 * is full.
 */
export function HomeLeaveCard({ className }: { className?: string }) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const online = useOnlineStatus()
  const titleId = useId()
  const balances = useListMyLeaveBalances(undefined, { query: { retry: false } })
  const code = company?.code.toLowerCase() ?? ''
  const main = balances.data ? mainBalance(balances.data) : undefined

  if (balances.isError) return null
  return (
    <Card role="region" aria-labelledby={titleId} className={cn('min-w-0', className)}>
      <CardContent className="grid gap-4">
        <h2 id={titleId} className="text-base font-semibold">
          {t('my.home.title')}
        </h2>
        {balances.isPending ? (
          <Skeleton className="h-16 w-full" aria-busy="true" />
        ) : main ? (
          <div className="grid gap-1">
            <p className="text-2xl font-semibold tracking-tight tabular-nums">
              {t('my.home.available', { days: formatDays(main.available, language) })}
            </p>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <LeaveColorDot color={main.leaveType.color} />
              {t('my.home.type', {
                type: main.leaveType.name,
                year: main.period.start.slice(0, 4),
              })}
            </p>
            {main.pending > 0 && (
              <p className="text-sm text-muted-foreground">
                {t('my.home.pending', { days: formatDays(main.pending, language) })}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t('my.home.none')}</p>
        )}
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          {online ? (
            <Button asChild>
              <Link to="/$company/leave/requests/new" params={{ company: code }}>
                {t('my.home.request')}
              </Link>
            </Button>
          ) : (
            <Button type="button" disabled>
              {t('my.home.request')}
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link to="/$company/leave" params={{ company: code }}>
              {t('my.home.view')}
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
