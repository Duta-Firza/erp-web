import { createFileRoute, Outlet, redirect, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'
import { navAreaOf, useActiveCompany } from '@/app/navigation'
import { AppShell } from '@/components/shell/app-shell'
import { applyUserLanguage } from '@/i18n'
import { loadSession, useMe } from '@/modules/iam/session'
import { SessionErrorPage } from '@/modules/iam/session-error-page'
import { UserMenu } from '@/modules/iam/user-menu'
import { CompanySwitcher } from '@/modules/org/company-switcher'
import { NotificationBell } from '@/modules/platform/notifications/notification-bell'
import { usePushSync } from '@/modules/platform/notifications/use-push-sync'

/**
 * Pathless layout for the signed-in app. The guard (IAM-01) loads `/me` and sends visitors without
 * a session to `/login?redirect=<where they were going>`. When `/me` cannot be loaded for another
 * reason (offline, server error), the error page offers a retry instead.
 */
export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ context, location }) => {
    const me = await loadSession(context.queryClient)
    if (!me) throw redirect({ to: '/login', search: { redirect: location.href }, replace: true })
    // Before the first paint of the app, so it never flashes in the device's language.
    applyUserLanguage(me.user.locale)
    return { me }
  },
  errorComponent: SessionErrorPage,
  component: AppLayout,
})

function AppLayout() {
  const me = useMe()
  const locale = me?.user.locale
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const company = useActiveCompany()
  // Signed in, the user's own language applies (PPL-05); a change in "Akun saya" lands here.
  useEffect(() => applyUserLanguage(locale), [locale])
  // Keeps this device's push subscription in step with the server (PLT-04), once a day.
  usePushSync(Boolean(me))
  // Inside a company, the company switcher takes the place of the app name (ORG-03).
  const switcher = navAreaOf(pathname) === 'app' ? company : undefined

  return (
    <AppShell
      account={({ expanded }) => <UserMenu expanded={expanded} />}
      topBarActions={
        <>
          <NotificationBell variant="topBar" />
          <UserMenu variant="topBar" />
        </>
      }
      headerActions={<NotificationBell variant="header" />}
      topBarIdentity={switcher && <CompanySwitcher company={switcher} variant="topBar" />}
      sidebarHeader={
        switcher &&
        (({ expanded }) => (
          <CompanySwitcher company={switcher} variant="sidebar" expanded={expanded} />
        ))
      }
    >
      <Outlet />
    </AppShell>
  )
}
