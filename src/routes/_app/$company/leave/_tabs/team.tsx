import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { LeaveCalendarScope } from '@/api/generated/model'
import { TeamCalendarPage, type TeamLeaveSearch } from '@/modules/leave/team/team-calendar-page'
import { isDay } from '@/modules/people/dates'

function isScope(value: unknown): value is LeaveCalendarScope {
  return Object.values(LeaveCalendarScope).some((scope) => scope === value)
}

/** "Cuti · Tim" (LEV-07): who in the team, or the company, is off each day. */
export const Route = createFileRoute('/_app/$company/leave/_tabs/team')({
  validateSearch: (search: Record<string, unknown>): TeamLeaveSearch => ({
    ...(search.view === 'month' && { view: 'month' as const }),
    ...(typeof search.date === 'string' && isDay(search.date) && { date: search.date }),
    ...(isScope(search.scope) && { scope: search.scope }),
    ...(typeof search.departmentId === 'string' && { departmentId: search.departmentId }),
    ...(typeof search.leaveTypeId === 'string' && { leaveTypeId: search.leaveTypeId }),
    ...(search.pending === 'hide' && { pending: 'hide' as const }),
  }),
  component: TeamRoute,
})

function TeamRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: TeamLeaveSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <TeamCalendarPage search={search} onSearchChange={onSearchChange} />
}
