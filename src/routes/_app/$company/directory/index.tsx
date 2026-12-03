import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { DirectoryPage, type DirectorySearch } from '@/modules/people/directory/directory-page'

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined
}

/** The employee directory (PPL-03). */
export const Route = createFileRoute('/_app/$company/directory/')({
  validateSearch: (search: Record<string, unknown>): DirectorySearch => {
    const q = text(search.q)
    const departmentId = text(search.departmentId)
    const workLocationId = text(search.workLocationId)
    const employee = text(search.employee)
    return {
      ...(q && { q }),
      ...(departmentId && { departmentId }),
      ...(workLocationId && { workLocationId }),
      ...(employee && { employee }),
    }
  },
  component: DirectoryRoute,
})

function DirectoryRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: DirectorySearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <DirectoryPage search={search} onSearchChange={onSearchChange} />
}
