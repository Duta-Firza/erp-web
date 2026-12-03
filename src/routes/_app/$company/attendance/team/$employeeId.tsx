import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { isMonth } from '@/modules/attendance/days/month'
import type { MyAttendanceSearch } from '@/modules/attendance/my/my-attendance-page'
import { TeamMemberPage } from '@/modules/attendance/team/team-member-page'
import { isDay } from '@/modules/people/dates'

/** One team member's attendance by month (ATT-09). */
export const Route = createFileRoute('/_app/$company/attendance/team/$employeeId')({
  validateSearch: (search: Record<string, unknown>): MyAttendanceSearch => ({
    ...(isMonth(search.month) && { month: search.month }),
    ...(typeof search.day === 'string' && isDay(search.day) && { day: search.day }),
  }),
  component: TeamMemberRoute,
})

function TeamMemberRoute() {
  const { employeeId } = Route.useParams()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: MyAttendanceSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return (
    <TeamMemberPage
      key={employeeId}
      employeeId={employeeId}
      search={search}
      onSearchChange={onSearchChange}
    />
  )
}
