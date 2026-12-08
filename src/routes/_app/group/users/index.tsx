import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { UserStatus } from '@/api/generated/model'
import { GroupUsersPage, type GroupUsersSearch } from '@/modules/iam/users/group-users-page'

function isUserStatus(value: unknown): value is UserStatus {
  return Object.values(UserStatus).some((status) => status === value)
}

/** Group users (IAM-04): accounts, their sessions, the disable switch and 2FA (OPS-05). */
export const Route = createFileRoute('/_app/group/users/')({
  validateSearch: (search: Record<string, unknown>): GroupUsersSearch => ({
    ...(typeof search.q === 'string' && search.q.trim() !== '' && { q: search.q }),
    ...(isUserStatus(search.status) && { status: search.status }),
    ...(search.mfa === 'required_missing' && { mfa: search.mfa }),
    ...(typeof search.user === 'string' && search.user !== '' && { user: search.user }),
  }),
  component: GroupUsersRoute,
})

function GroupUsersRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: GroupUsersSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <GroupUsersPage search={search} onSearchChange={onSearchChange} />
}
