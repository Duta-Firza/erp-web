import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { BalanceDetailPage } from '@/modules/leave/my/balance-detail-page'
import { isDay } from '@/modules/people/dates'

interface BalanceSearch {
  /** Any date of the leave year; the current one when missing. */
  period?: string
}

/** "Detail saldo" (LEV-06): one tracked type's leave year and its ledger. */
export const Route = createFileRoute('/_app/$company/leave/balances/$leaveTypeId')({
  validateSearch: (search: Record<string, unknown>): BalanceSearch =>
    typeof search.period === 'string' && isDay(search.period) ? { period: search.period } : {},
  component: BalanceRoute,
})

function BalanceRoute() {
  const { leaveTypeId } = Route.useParams()
  const { period } = Route.useSearch()
  const navigate = Route.useNavigate()
  const onPeriodChange = useCallback(
    (next: string) => void navigate({ search: { period: next }, replace: true }),
    [navigate],
  )
  return (
    <BalanceDetailPage
      key={leaveTypeId}
      leaveTypeId={leaveTypeId}
      period={period}
      onPeriodChange={onPeriodChange}
    />
  )
}
