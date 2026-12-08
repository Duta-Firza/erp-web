import { createRootRouteWithContext, Outlet } from '@tanstack/react-router'
import { Devtools } from '@/app/devtools'
import { NotFoundPage } from '@/app/not-found-page'
import type { RouterContext } from '@/app/router-context'
import { ServiceWorkerMessages } from '@/app/service-worker-messages'
import { AppShell } from '@/components/shell/app-shell'
import { FeedbackProvider } from '@/modules/help/feedback/feedback-provider'
import { MfaSetupRedirect } from '@/modules/iam/mfa/mfa-setup-redirect'
import { SessionExpiryHandler } from '@/modules/iam/session-expiry-handler'
import { UserMenu } from '@/modules/iam/user-menu'

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  // Unknown URLs keep the navigation, so the user can always get back.
  notFoundComponent: () => (
    <AppShell
      account={({ expanded }) => <UserMenu expanded={expanded} />}
      topBarActions={<UserMenu variant="topBar" />}
    >
      <NotFoundPage />
    </AppShell>
  ),
})

function RootLayout() {
  return (
    // "Kirim masukan" (OPS-06), mounted once: Bantuan, the menu and error states open it.
    <FeedbackProvider>
      <SessionExpiryHandler />
      <MfaSetupRedirect />
      <ServiceWorkerMessages />
      <Outlet />
      <Devtools />
    </FeedbackProvider>
  )
}
