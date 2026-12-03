import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { isMonth } from '@/modules/attendance/days/month'
import {
  MyAttendancePage,
  type MyAttendanceSearch,
} from '@/modules/attendance/my/my-attendance-page'
import { isDay } from '@/modules/people/dates'

/** The employee's own attendance by month (ATT-08). */
export const Route = createFileRoute('/_app/$company/attendance/')({
  validateSearch: (search: Record<string, unknown>): MyAttendanceSearch => ({
    ...(isMonth(search.month) && { month: search.month }),
    ...(typeof search.day === 'string' && isDay(search.day) && { day: search.day }),
  }),
  component: MyAttendanceRoute,
})

function MyAttendanceRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: MyAttendanceSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <MyAttendancePage search={search} onSearchChange={onSearchChange} />
}
