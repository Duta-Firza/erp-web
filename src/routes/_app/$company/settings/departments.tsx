import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { DepartmentsPage, type DepartmentsSearch } from '@/modules/org/departments/departments-page'

export const Route = createFileRoute('/_app/$company/settings/departments')({
  validateSearch: (search: Record<string, unknown>): DepartmentsSearch => ({
    ...(search.status === 'all' && { status: 'all' as const }),
    ...(typeof search.selected === 'string' &&
      search.selected !== '' && { selected: search.selected }),
  }),
  component: DepartmentsRoute,
})

function DepartmentsRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: DepartmentsSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <DepartmentsPage search={search} onSearchChange={onSearchChange} />
}
