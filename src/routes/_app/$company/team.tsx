import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { TeamPage } from '@/modules/people/directory/team-page'

interface TeamSearch {
  /** Include the indirect reports. */
  all?: true
}

/** "Tim saya" (PPL-03): the caller's reports in this company. */
export const Route = createFileRoute('/_app/$company/team')({
  validateSearch: (search: Record<string, unknown>): TeamSearch =>
    search.all === true || search.all === 'true' || search.all === '1' ? { all: true } : {},
  component: TeamRoute,
})

function TeamRoute() {
  const { all = false } = Route.useSearch()
  const navigate = Route.useNavigate()
  const onAllChange = useCallback(
    (next: boolean) => void navigate({ search: next ? { all: true } : {}, replace: true }),
    [navigate],
  )
  return <TeamPage all={all} onAllChange={onAllChange} />
}
