import type { QueryClient } from '@tanstack/react-query'
import {
  getListApprovalInboxQueryKey,
  getListApprovalRequestTypesQueryOptions,
  listApprovalInbox,
} from '@/api/generated/endpoints/approvals/approvals'
import type { ApprovalRequestType } from '@/api/generated/model'
import { cursorListOptions } from '@/api/use-cursor-list'

/*
 * Persetujuan's first screen (APR-02): the request types of the filter and the inbox list, built
 * in one place so the route loaders prefetch exactly what the page reads (OPS-08).
 */

export const INBOX_PAGE_SIZE = 20

/** The request types change rarely: the filter keeps them for ten minutes. */
export const REQUEST_TYPES_STALE_TIME = 10 * 60_000

/** "Menunggu" or "Riwayat", filtered by request type and requester name. */
export function inboxList(
  view: 'pending' | 'decided',
  requestType: ApprovalRequestType | undefined,
  q: string | undefined,
) {
  const params = { view, requestType, q, limit: INBOX_PAGE_SIZE }
  return {
    queryKey: getListApprovalInboxQueryKey(params),
    fetchPage: (cursor: string | undefined, signal: AbortSignal) =>
      listApprovalInbox({ ...params, cursor }, { signal }),
  }
}

/** The type filter's options, with the page's code. */
export function prefetchRequestTypes(queryClient: QueryClient): Promise<void> {
  return queryClient.prefetchQuery({
    ...getListApprovalRequestTypesQueryOptions(),
    staleTime: REQUEST_TYPES_STALE_TIME,
  })
}

/** The first page of "Menunggu" or "Riwayat", with the page's code. Not awaited. */
export function prefetchInbox(
  queryClient: QueryClient,
  view: 'pending' | 'decided',
  search: { type?: ApprovalRequestType; q?: string },
): void {
  void queryClient.prefetchInfiniteQuery(cursorListOptions(inboxList(view, search.type, search.q)))
}
