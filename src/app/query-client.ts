import { type DefaultOptions, MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { isUnauthenticated } from '@/modules/iam/session'
import { notifySessionExpired } from '@/modules/iam/session-events'

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: {
      /** The `/me` query: a 401 before it ever loaded means "not signed in", not "expired". */
      sessionProbe?: boolean
    }
    mutationMeta: {
      /** The mutation handles `401 UNAUTHENTICATED` itself (sign-out). */
      ignoreUnauthenticated?: boolean
    }
  }
}

const MAX_QUERY_RETRIES = 2

function httpStatusOf(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const { status } = error
    return typeof status === 'number' ? status : undefined
  }
  return undefined
}

/**
 * Retry network failures and server errors a couple of times, but never client errors (4xx): a
 * validation error, a missing permission or a missing record will not fix itself. 408 and 429 are
 * the exceptions because they are transient.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  const status = httpStatusOf(error)
  if (status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 429) {
    return false
  }
  return failureCount < MAX_QUERY_RETRIES
}

/**
 * The app's query client. Any `401 UNAUTHENTICATED` from a query or mutation of a signed-in user
 * raises the session-expired signal (IAM-01), except the very first `/me` load (no session yet,
 * which the route guard handles) and mutations that opt out.
 */
export function createQueryClient(overrides: DefaultOptions = {}): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (!isUnauthenticated(error)) return
        if (query.meta?.sessionProbe && query.state.data === undefined) return
        notifySessionExpired()
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (isUnauthenticated(error) && !mutation.meta?.ignoreUnauthenticated) {
          notifySessionExpired()
        }
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: shouldRetryQuery,
        ...overrides.queries,
      },
      mutations: {
        // Mutations are retried only where they carry an idempotency key, case by case.
        retry: false,
        ...overrides.mutations,
      },
    },
  })
}
