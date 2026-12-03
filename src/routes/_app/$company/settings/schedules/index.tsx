import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { SchedulesPage, type SchedulesSearch } from '@/modules/attendance/schedules/schedules-page'

/** Work schedules (ATT-02). */
export const Route = createFileRoute('/_app/$company/settings/schedules/')({
  validateSearch: (search: Record<string, unknown>): SchedulesSearch => ({
    ...(search.status === 'all' && { status: 'all' as const }),
    ...(typeof search.schedule === 'string' &&
      search.schedule !== '' && { schedule: search.schedule }),
  }),
  component: SchedulesRoute,
})

function SchedulesRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: SchedulesSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <SchedulesPage search={search} onSearchChange={onSearchChange} />
}
