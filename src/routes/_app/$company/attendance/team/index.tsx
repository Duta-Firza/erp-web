import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { TeamFilter, TeamScope } from '@/api/generated/model'
import {
  TeamAttendancePage,
  type TeamAttendanceSearch,
} from '@/modules/attendance/team/team-attendance-page'
import { isDay } from '@/modules/people/dates'

function isScope(value: unknown): value is TeamScope {
  return Object.values(TeamScope).some((scope) => scope === value)
}

function isFilter(value: unknown): value is TeamFilter {
  return Object.values(TeamFilter).some((filter) => filter === value)
}

/** The team's attendance on a day (ATT-09). */
export const Route = createFileRoute('/_app/$company/attendance/team/')({
  validateSearch: (search: Record<string, unknown>): TeamAttendanceSearch => ({
    ...(typeof search.date === 'string' && isDay(search.date) && { date: search.date }),
    ...(isScope(search.scope) && { scope: search.scope }),
    ...(typeof search.departmentId === 'string' &&
      search.departmentId !== '' && { departmentId: search.departmentId }),
    ...(isFilter(search.status) && { status: search.status }),
    ...(typeof search.q === 'string' && search.q.trim() !== '' && { q: search.q }),
    ...(search.view === 'map' && { view: 'map' as const }),
  }),
  component: TeamAttendanceRoute,
})

function TeamAttendanceRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: TeamAttendanceSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <TeamAttendancePage search={search} onSearchChange={onSearchChange} />
}
