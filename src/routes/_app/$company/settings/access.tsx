import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { AssignableCompanyRoleCode } from '@/api/generated/model'
import { CompanyAccessPage, type CompanyAccessSearch } from '@/modules/iam/company-access-page'

function isAssignableRole(value: unknown): value is AssignableCompanyRoleCode {
  return Object.values(AssignableCompanyRoleCode).some((role) => role === value)
}

export const Route = createFileRoute('/_app/$company/settings/access')({
  validateSearch: (search: Record<string, unknown>): CompanyAccessSearch =>
    isAssignableRole(search.role) ? { role: search.role } : {},
  component: CompanyAccessRoute,
})

function CompanyAccessRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: CompanyAccessSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <CompanyAccessPage search={search} onSearchChange={onSearchChange} />
}
