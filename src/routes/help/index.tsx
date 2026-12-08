import { createFileRoute } from '@tanstack/react-router'
import { HelpHomePage } from '@/modules/help/help-home-page'

interface HelpSearch {
  /** The search field's text, so Back returns to the same results. */
  q?: string
}

export const Route = createFileRoute('/help/')({
  validateSearch: (search: Record<string, unknown>): HelpSearch =>
    typeof search.q === 'string' && search.q !== '' ? { q: search.q.slice(0, 100) } : {},
  component: HelpRoute,
})

function HelpRoute() {
  const { q } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <HelpHomePage
      query={q ?? ''}
      onQueryChange={(next) =>
        void navigate({ search: next === '' ? {} : { q: next }, replace: true })
      }
    />
  )
}
