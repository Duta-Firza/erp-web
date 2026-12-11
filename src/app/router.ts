import type { QueryClient } from '@tanstack/react-query'
import { createRouter, type RouterHistory } from '@tanstack/react-router'
import { loadSession } from '@/modules/iam/session'
import { routeTree } from '@/routeTree.gen'
import { RouteErrorPage } from './route-error-page'

interface CreateAppRouterOptions {
  queryClient: QueryClient
  /** Defaults to browser history. Tests pass a memory history. */
  history?: RouterHistory
}

export function createAppRouter({ queryClient, history }: CreateAppRouterOptions) {
  return createRouter({
    routeTree,
    history,
    context: { queryClient },
    defaultPreload: 'intent',
    // TanStack Query owns caching, so the router always asks it.
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    defaultErrorComponent: RouteErrorPage,
  })
}

export type AppRouter = ReturnType<typeof createAppRouter>

/** The routes whose guard loads the session (`loadSession`): the app, Bantuan and sign-in. */
const SESSION_ROUTES: ReadonlySet<string> = new Set(['/_app', '/help', '/login'])

/**
 * Starts the opening page's loads before React renders (OPS-08): the code of every route matching
 * `pathname`, and `/me` when one of them checks the session. Otherwise the page's code would only
 * be asked for once the `_app` guard had `/me`. Nothing renders sooner: the guard still decides
 * first, and code loaded for a page it redirects from is simply unused. Failures are left to the
 * navigation, which loads again and shows its own error.
 */
export function startOpeningLoads(router: AppRouter, queryClient: QueryClient, pathname: string) {
  const [routes] = router.getMatchedRoutes(pathname)
  if (routes.some((route) => SESSION_ROUTES.has(route.id))) {
    void loadSession(queryClient).catch(() => undefined)
  }
  for (const route of routes) void router.loadRouteChunk(route)?.catch(() => undefined)
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
