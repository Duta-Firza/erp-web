import { lazy, Suspense } from 'react'

const enabled = import.meta.env.DEV && import.meta.env.MODE !== 'test'

// Loaded only in development. Production builds drop these imports entirely.
const ReactQueryDevtools = enabled
  ? lazy(() =>
      import('@tanstack/react-query-devtools').then((m) => ({ default: m.ReactQueryDevtools })),
    )
  : null

const TanStackRouterDevtools = enabled
  ? lazy(() =>
      import('@tanstack/react-router-devtools').then((m) => ({
        default: m.TanStackRouterDevtools,
      })),
    )
  : null

export function Devtools() {
  if (!ReactQueryDevtools || !TanStackRouterDevtools) return null
  return (
    <Suspense fallback={null}>
      <ReactQueryDevtools buttonPosition="bottom-left" />
      <TanStackRouterDevtools position="bottom-right" />
    </Suspense>
  )
}
