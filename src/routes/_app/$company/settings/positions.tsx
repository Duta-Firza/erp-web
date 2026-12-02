import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { PositionsPage, type PositionsSearch } from '@/modules/org/positions/positions-page'

export const Route = createFileRoute('/_app/$company/settings/positions')({
  validateSearch: (search: Record<string, unknown>): PositionsSearch => ({
    ...(search.tab === 'levels' && { tab: 'levels' as const }),
    ...(typeof search.q === 'string' && search.q.trim() !== '' && { q: search.q }),
    ...(search.status === 'all' && { status: 'all' as const }),
  }),
  component: PositionsRoute,
})

function PositionsRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: PositionsSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <PositionsPage search={search} onSearchChange={onSearchChange} />
}
