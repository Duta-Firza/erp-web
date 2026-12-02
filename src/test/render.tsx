import type { QueryClient } from '@tanstack/react-query'
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { AppProviders } from '@/app/providers'
import { createQueryClient } from '@/app/query-client'
import { createAppRouter } from '@/app/router'

/**
 * The app's query client (with its session-expiry handling), for tests: no retries and no
 * garbage-collection timers left running.
 */
export function createTestQueryClient(): QueryClient {
  return createQueryClient({
    queries: { retry: false, gcTime: Number.POSITIVE_INFINITY },
    mutations: { retry: false },
  })
}

/** Renders a component inside the app providers (theme, query, tooltips, toaster). */
export function renderWithProviders(ui: ReactElement, queryClient = createTestQueryClient()) {
  return {
    queryClient,
    ...render(<AppProviders queryClient={queryClient}>{ui}</AppProviders>),
  }
}

/** Renders the real route tree at `path`, with a memory history. */
export function renderRoute(path: string, queryClient = createTestQueryClient()) {
  const router = createAppRouter({
    queryClient,
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  return {
    router,
    queryClient,
    ...render(
      <AppProviders queryClient={queryClient}>
        <RouterProvider router={router} />
      </AppProviders>,
    ),
  }
}
