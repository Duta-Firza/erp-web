import type { QueryClient } from '@tanstack/react-query'
import { getGetMyTeamQueryOptions, useGetMyTeam } from '@/api/generated/endpoints/me/me'
import { useActiveCompany } from '@/app/navigation'
import { useCan } from '@/modules/iam/permissions'

/**
 * Whether Cuti shows the "Tim" tab: for readers of the company's leave records, or a manager with
 * direct reports. Its own module (OPS-08), so Cuti's tabs do not load the team calendar's code.
 */
export function useShowsLeaveTeam(): boolean {
  const company = useActiveCompany()
  const can = useCan()
  const team = useGetMyTeam(
    { include: 'direct' },
    { query: { enabled: Boolean(company), retry: false } },
  )
  const readsCompany = Boolean(company && can('leave.record.read', company.id))
  return readsCompany || (team.data?.data.length ?? 0) > 0
}

/** The direct reports `useShowsLeaveTeam` asks for, with the page's code (OPS-08). */
export function prefetchMyTeam(queryClient: QueryClient): Promise<void> {
  return queryClient.prefetchQuery({
    ...getGetMyTeamQueryOptions({ include: 'direct' }),
    retry: false,
  })
}
