import { QueryClient } from '@tanstack/react-query'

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

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: shouldRetryQuery,
      },
      mutations: {
        // Mutations are retried only where they carry an idempotency key, case by case.
        retry: false,
      },
    },
  })
}
