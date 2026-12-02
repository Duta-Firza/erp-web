import { createRootRouteWithContext, Outlet } from '@tanstack/react-router'
import { Devtools } from '@/app/devtools'
import { NotFoundPage } from '@/app/not-found-page'
import type { RouterContext } from '@/app/router-context'
import { AppShell } from '@/components/shell/app-shell'

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  // Unknown URLs keep the navigation, so the user can always get back.
  notFoundComponent: () => (
    <AppShell>
      <NotFoundPage />
    </AppShell>
  ),
})

function RootLayout() {
  return (
    <>
      <Outlet />
      <Devtools />
    </>
  )
}
