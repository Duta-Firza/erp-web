import { createRootRouteWithContext, Outlet } from '@tanstack/react-router'
import { Devtools } from '@/app/devtools'
import { NotFoundPage } from '@/app/not-found-page'
import type { RouterContext } from '@/app/router-context'

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFoundPage,
})

function RootLayout() {
  return (
    <>
      <Outlet />
      <Devtools />
    </>
  )
}
