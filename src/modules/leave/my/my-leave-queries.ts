import type { QueryClient } from '@tanstack/react-query'
import { getGetCompanyQueryKey } from '@/api/generated/endpoints/company/company'
import {
  getGetMyLeaveUsageQueryOptions,
  getListMyLeaveBalancesQueryOptions,
  getListMyLeaveRequestsQueryKey,
  getListMyLeaveTypesQueryOptions,
  listMyLeaveRequests,
} from '@/api/generated/endpoints/leave/leave'
import {
  type Company,
  type LeaveRequestStatus,
  type ListMyLeaveRequestsParams,
  type MeResponse,
  LeaveRequestStatus as Statuses,
} from '@/api/generated/model'
import { cursorListOptions } from '@/api/use-cursor-list'
import { isEmployed } from '@/app/navigation'
import { can } from '@/modules/iam/permissions'
import { findCompany } from '@/modules/org/active-company'
import { todayIn } from '@/modules/people/dates'

/*
 * Cuti's first screen (LEV-06): the queries "Saldo cuti", "Cuti mendatang", "Pengajuan saya" and
 * "Jenis cuti lainnya" read, built in one place so the route loader prefetches exactly what the page
 * then reads from the cache (OPS-08).
 */

export const PAGE_SIZE = 20
const FALLBACK_TIMEZONE = 'Asia/Jakarta'

/** A page of my leave requests with these filters, for `useCursorList` or `cursorListOptions`. */
function myLeaveRequests(params: ListMyLeaveRequestsParams) {
  return {
    queryKey: getListMyLeaveRequestsQueryKey(params),
    fetchPage: (cursor: string | undefined, signal: AbortSignal) =>
      listMyLeaveRequests({ ...params, cursor }, { signal }),
  }
}

/** "Cuti mendatang": approved leave from today on. */
export function upcomingLeaveList(today: string) {
  return myLeaveRequests({ status: Statuses.approved, from: today, limit: PAGE_SIZE })
}

/** "Pengajuan saya": every request of a year, or those with one status. */
export function myLeaveRequestList(status: LeaveRequestStatus | 'all', year: number) {
  return myLeaveRequests({ ...(status !== 'all' && { status }), year, limit: PAGE_SIZE })
}

/**
 * Starts Cuti's requests with the page's code (OPS-08), for members employed in the company; the
 * others get the "not an employee" state from the balances alone. "Today" uses the timezone the
 * page's first render uses: the company's when it is already cached, else Jakarta. Resolves with
 * the balances, the first section, whose height decides where everything below it sits; the route
 * waits for them, at most a second.
 */
export function prefetchMyLeave(
  queryClient: QueryClient,
  me: MeResponse,
  code: string,
): Promise<void> {
  const company = findCompany(me, code)
  if (!company || !isEmployed(me, company)) return Promise.resolve()
  const cached = can(me, 'org.company.read', company.id)
    ? queryClient.getQueryData<Company>(getGetCompanyQueryKey())
    : undefined
  const today = todayIn(cached?.defaultTimezone ?? FALLBACK_TIMEZONE)
  const balances = queryClient.prefetchQuery({
    ...getListMyLeaveBalancesQueryOptions(),
    retry: false,
  })
  void queryClient.prefetchInfiniteQuery(cursorListOptions(upcomingLeaveList(today)))
  void queryClient.prefetchInfiniteQuery(
    cursorListOptions(myLeaveRequestList('all', Number(today.slice(0, 4)))),
  )
  void queryClient.prefetchQuery({ ...getListMyLeaveTypesQueryOptions(), retry: false })
  void queryClient.prefetchQuery({ ...getGetMyLeaveUsageQueryOptions(), retry: false })
  return balances
}
