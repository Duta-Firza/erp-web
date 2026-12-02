import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import {
  WorkLocationsPage,
  type WorkLocationsSearch,
} from '@/modules/org/locations/work-locations-page'

export const Route = createFileRoute('/_app/$company/settings/locations')({
  validateSearch: (search: Record<string, unknown>): WorkLocationsSearch => ({
    ...(typeof search.q === 'string' && search.q.trim() !== '' && { q: search.q }),
    ...(search.status === 'all' && { status: 'all' as const }),
  }),
  component: WorkLocationsRoute,
})

function WorkLocationsRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: WorkLocationsSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <WorkLocationsPage search={search} onSearchChange={onSearchChange} />
}
