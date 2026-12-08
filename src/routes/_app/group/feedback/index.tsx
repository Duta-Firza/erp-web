import { createFileRoute } from '@tanstack/react-router'
import { loadNamespace } from '@/i18n'
import { FeedbackInboxPage } from '@/modules/platform/feedback/feedback-inbox-page'
import { validateFeedbackInboxSearch } from '@/modules/platform/feedback/feedback-search'

/** "Masukan" (OPS-06): the feedback inbox of the Group Super Admins. */
export const Route = createFileRoute('/_app/group/feedback/')({
  validateSearch: validateFeedbackInboxSearch,
  // The feedback strings live in the lazy `help` namespace (OPS-07).
  loader: () => loadNamespace('help'),
  component: FeedbackInboxRoute,
})

function FeedbackInboxRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <FeedbackInboxPage
      search={search}
      onSearchChange={(next) => void navigate({ search: next, replace: true })}
    />
  )
}
