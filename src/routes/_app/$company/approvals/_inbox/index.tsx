import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { ApprovalsInbox, type InboxSearch } from '@/modules/approvals/inbox/approvals-inbox'
import { prefetchInbox } from '@/modules/approvals/inbox/inbox-queries'
import { validateInboxSearch } from '@/modules/approvals/inbox/inbox-search'

/** "Menunggu": the steps waiting for me, oldest first (APR-02). */
export const Route = createFileRoute('/_app/$company/approvals/_inbox/')({
  validateSearch: validateInboxSearch,
  // The list starts with the page's code (OPS-08). Not awaited.
  loaderDeps: ({ search }) => ({ type: search.type, q: search.q }),
  loader: ({ context, deps }) => prefetchInbox(context.queryClient, 'pending', deps),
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
