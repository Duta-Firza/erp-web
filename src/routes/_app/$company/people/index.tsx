import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { AccountStatus, EmploymentType } from '@/api/generated/model'
import { EmployeesPage, type EmployeesSearch } from '@/modules/people/employees-page'

function isEmploymentType(value: unknown): value is EmploymentType {
  return Object.values(EmploymentType).some((type) => type === value)
}

function isAccountStatus(value: unknown): value is AccountStatus {
  return Object.values(AccountStatus).some((status) => status === value)
}

export const Route = createFileRoute('/_app/$company/people/')({
  validateSearch: (search: Record<string, unknown>): EmployeesSearch => ({
    ...(typeof search.q === 'string' && search.q.trim() !== '' && { q: search.q }),
    ...((search.status === 'ended' || search.status === 'all') && { status: search.status }),
    ...(typeof search.departmentId === 'string' &&
      search.departmentId !== '' && { departmentId: search.departmentId }),
    ...(isEmploymentType(search.type) && { type: search.type }),
    ...(isAccountStatus(search.account) && { account: search.account }),
  }),
  component: EmployeesRoute,
})

function EmployeesRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: EmployeesSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <EmployeesPage search={search} onSearchChange={onSearchChange} />
}
