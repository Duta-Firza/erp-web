import { type QueryClient, useQuery } from '@tanstack/react-query'
import { getGetMeQueryOptions } from '@/api/generated/endpoints/me/me'
import type { MeResponse } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'

/**
 * The signed-in user (`GET /api/v1/me`). It is the session probe: a 401 on the first load means
 * "not signed in" (the route guard redirects quietly), while a 401 after a successful load means
 * the session ended (the query client raises the session-expired signal). It refetches on window
 * focus once stale, so role and membership changes reach the UI within one refetch.
 */
export function meQueryOptions() {
  return getGetMeQueryOptions({ query: { meta: { sessionProbe: true } } })
}

/** `401 UNAUTHENTICATED`: no valid session cookie. */
export function isUnauthenticated(error: unknown): boolean {
  return isApiProblem(error) && error.status === 401 && error.code === 'UNAUTHENTICATED'
}

/**
 * For route guards: the signed-in user (cached `/me`, revalidated in the background when stale),
 * or `null` without a session. Other failures (offline, server errors) are thrown.
 */
export async function loadSession(queryClient: QueryClient): Promise<MeResponse | null> {
  try {
    return await queryClient.ensureQueryData({ ...meQueryOptions(), revalidateIfStale: true })
  } catch (error) {
    if (isUnauthenticated(error)) return null
    throw error
  }
}

/**
 * Like `loadSession`, but always asks the API (OPS-05): for the 2FA setup guard, where a cached
 * `/me` that still says "setup required" (or no longer does) would send the user the wrong way.
 */
export async function fetchFreshSession(queryClient: QueryClient): Promise<MeResponse | null> {
  try {
    return await queryClient.fetchQuery({ ...meQueryOptions(), staleTime: 0 })
  } catch (error) {
    if (isUnauthenticated(error)) return null
    throw error
  }
}

/** The signed-in user inside the app. `undefined` only while the cache is being reset. */
export function useMe(): MeResponse | undefined {
  return useQuery(meQueryOptions()).data
}

/**
 * The `/me` query itself, for what needs more than the data: for example refetching it when a
 * company logo's presigned URL (PLT-02) has expired.
 */
export function useMeQuery() {
  return useQuery(meQueryOptions())
}
