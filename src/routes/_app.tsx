import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { AppShell } from '@/components/shell/app-shell'
import { loadSession } from '@/modules/iam/session'
import { SessionErrorPage } from '@/modules/iam/session-error-page'
import { UserMenu } from '@/modules/iam/user-menu'

/**
 * Pathless layout for the signed-in app. The guard (IAM-01) loads `/me` and sends visitors without
 * a session to `/login?redirect=<where they were going>`. When `/me` cannot be loaded for another
 * reason (offline, server error), the error page offers a retry instead.
 */
export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ context, location }) => {
    const me = await loadSession(context.queryClient)
    if (!me) throw redirect({ to: '/login', search: { redirect: location.href }, replace: true })
    return { me }
  },
  errorComponent: SessionErrorPage,
  component: () => (
    <AppShell account={({ expanded }) => <UserMenu expanded={expanded} />}>
      <Outlet />
    </AppShell>
  ),
})
