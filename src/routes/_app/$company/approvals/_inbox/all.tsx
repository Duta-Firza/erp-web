import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { ApprovalsInbox, type InboxSearch } from '@/modules/approvals/inbox/approvals-inbox'
import { validateInboxSearch } from '@/modules/approvals/inbox/inbox-search'

/** "Semua": every request in the company, for `approvals.request.read` (APR-02). */
export const Route = createFileRoute('/_app/$company/approvals/_inbox/all')({
  validateSearch: validateInboxSearch,
  component: InboxRoute,
})

function InboxRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (next: InboxSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  return <ApprovalsInbox view="all" search={search} onSearchChange={onSearchChange} />
}
