import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { useEffect } from 'react'
import { AppShell } from '@/components/shell/app-shell'
import { followSuggestedLanguage } from '@/i18n'
import { loadSession, useMe } from '@/modules/iam/session'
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
  component: AppLayout,
})

function AppLayout() {
  const locale = useMe()?.user.locale
  // The user's own language applies until they pick one on this device.
  useEffect(() => followSuggestedLanguage(locale), [locale])

  return (
    <AppShell
      account={({ expanded }) => <UserMenu expanded={expanded} />}
      topBarActions={<UserMenu variant="topBar" />}
    >
      <Outlet />
    </AppShell>
  )
}
