import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { useCan } from '@/modules/iam/permissions'
import { AuditLogPage, type AuditSearch } from '@/modules/platform/audit/audit-log-page'
import { groupAuditScope } from '@/modules/platform/audit/audit-scopes'
import { validateAuditSearch } from '@/modules/platform/audit/audit-search'

export const Route = createFileRoute('/_app/group/audit')({
  validateSearch: (search: Record<string, unknown>): AuditSearch =>
    validateAuditSearch(search, true),
  component: GroupAuditRoute,
})

function GroupAuditRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const can = useCan()
  const onSearchChange = useCallback(
    (next: AuditSearch) => void navigate({ search: next, replace: !next.entry }),
    [navigate],
  )
  return (
    <AuditLogPage
      scope={groupAuditScope}
      allowed={can('platform.audit_log.read')}
      search={search}
      onSearchChange={onSearchChange}
    />
  )
}
