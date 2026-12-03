import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import {
  useGetApprovalsSummary,
  useGetMyApprovalsSummary,
} from '@/api/generated/endpoints/approvals/approvals'
import { onPushReceived } from '@/app/service-worker-messages'

/** How often the approval counts refresh while the app is visible (APR-02). */
export const APPROVALS_REFRESH_MS = 60_000

/** Whether a query belongs to the approvals API (lists, counts, details). */
function isApprovalsQuery(key: readonly unknown[]): boolean {
  const [first] = key
  return (
    typeof first === 'string' &&
    (first.startsWith('/api/v1/approvals') || first === '/api/v1/me/approvals/summary')
  )
}

/** Refreshes every approvals list, count and detail, after a decision for example. */
export function invalidateApprovals(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ predicate: (query) => isApprovalsQuery(query.queryKey) })
}

/**
 * The caller's approvals in the active company (APR-02): how many steps wait for them, by type,
 * and `canApprove` for the "Persetujuan" tab. It refreshes when the app regains focus, every 60
 * seconds while visible, after each decision and when a push arrives.
 */
export function useApprovalsSummary(enabled: boolean) {
  const queryClient = useQueryClient()
  useEffect(
    () => (enabled ? onPushReceived(() => void invalidateApprovals(queryClient)) : undefined),
    [enabled, queryClient],
  )
  return useGetApprovalsSummary({
    query: {
      enabled,
      refetchInterval: APPROVALS_REFRESH_MS,
      refetchIntervalInBackground: false,
      retry: false,
    },
  })
}

/** How many steps wait for the caller in each company they can open (the company switcher). */
export function useApprovalCountsByCompany(enabled: boolean): ReadonlyMap<string, number> {
  const summary = useGetMyApprovalsSummary({
    query: {
      enabled,
      refetchInterval: APPROVALS_REFRESH_MS,
      refetchIntervalInBackground: false,
      retry: false,
    },
  })
  return new Map((summary.data ?? []).map((entry) => [entry.companyId, entry.pending]))
}
