import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { parseReportsSearch, type ReportsSearch } from '@/modules/attendance/reports/report-search'
import { ReportsPage } from '@/modules/attendance/reports/reports-page'

/** Attendance reports (ATT-10): the recap, daily and events views, with the export. */
export const Route = createFileRoute('/_app/$company/attendance/reports')({
  validateSearch: (search: Record<string, unknown>): ReportsSearch => parseReportsSearch(search),
  component: ReportsRoute,
})

function ReportsRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: ReportsSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <ReportsPage search={search} onSearchChange={onSearchChange} />
}
