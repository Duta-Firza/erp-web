import type { QueryClient } from '@tanstack/react-query'

/** Context available to every route (loaders, beforeLoad). Auth and tenant context come later. */
export interface RouterContext {
  queryClient: QueryClient
}
