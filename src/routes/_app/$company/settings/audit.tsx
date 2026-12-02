import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { useActiveCompany } from '@/app/navigation'
import { useCan } from '@/modules/iam/permissions'
import { AuditLogPage, type AuditSearch } from '@/modules/platform/audit/audit-log-page'
import { companyAuditScope } from '@/modules/platform/audit/audit-scopes'
import { validateAuditSearch } from '@/modules/platform/audit/audit-search'

export const Route = createFileRoute('/_app/$company/settings/audit')({
  validateSearch: (search: Record<string, unknown>): AuditSearch =>
    validateAuditSearch(search, false),
  component: CompanyAuditRoute,
})

function CompanyAuditRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const company = useActiveCompany()
  const can = useCan()
  const onSearchChange = useCallback(
    (next: AuditSearch) => void navigate({ search: next, replace: !next.entry }),
    [navigate],
  )
  return (
    <AuditLogPage
      scope={companyAuditScope}
      allowed={company !== undefined && can('platform.audit_log.read', company.id)}
      search={search}
      onSearchChange={onSearchChange}
    />
  )
}
