import { RouterProvider } from '@tanstack/react-router'
import { setRouteIdResolver } from '@/lib/monitoring'
import { AppProviders } from './providers'
import { PwaUpdatePrompt } from './pwa-update-prompt'
import { createQueryClient } from './query-client'
import { createAppRouter } from './router'

const queryClient = createQueryClient()
const router = createAppRouter({ queryClient })
// Error reports name the route (`/_app/$company/attendance/`), never the URL (OPS-04).
setRouteIdResolver((path) => router.getMatchedRoutes(path)[2]?.id)

export function App() {
  return (
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
      <PwaUpdatePrompt />
    </AppProviders>
  )
}
