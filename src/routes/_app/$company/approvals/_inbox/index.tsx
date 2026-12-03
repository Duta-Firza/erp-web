import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { ApprovalsInbox, type InboxSearch } from '@/modules/approvals/inbox/approvals-inbox'
import { validateInboxSearch } from '@/modules/approvals/inbox/inbox-search'

/** "Menunggu": the steps waiting for me, oldest first (APR-02). */
export const Route = createFileRoute('/_app/$company/approvals/_inbox/')({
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
  return <ApprovalsInbox view="pending" search={search} onSearchChange={onSearchChange} />
}
