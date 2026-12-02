import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { CompanyStatus } from '@/api/generated/model'
import { CompaniesPage, type CompaniesSearch } from '@/modules/org/companies-page'

function isCompanyStatus(value: unknown): value is CompanyStatus {
  return Object.values(CompanyStatus).some((status) => status === value)
}

export const Route = createFileRoute('/_app/group/companies/')({
  validateSearch: (search: Record<string, unknown>): CompaniesSearch => ({
    ...(typeof search.q === 'string' && search.q.trim() !== '' && { q: search.q }),
    ...(isCompanyStatus(search.status) && { status: search.status }),
  }),
  component: CompaniesRoute,
})

function CompaniesRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: CompaniesSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <CompaniesPage search={search} onSearchChange={onSearchChange} />
}
