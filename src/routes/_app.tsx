import { createFileRoute, Outlet, redirect, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'
import { navAreaOf, useActiveCompany } from '@/app/navigation'
import { BiloLoading } from '@/components/bilo/bilo-loading'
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
 * a session to `/login?redirect=<where they were going>`, and accounts that must set up 2FA first
 * to `/two-factor-setup` (OPS-05). When `/me` cannot be loaded for another
 * reason (offline, server error), the error page offers a retry instead.
 */
export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ context, location }) => {
    const me = await loadSession(context.queryClient)
    if (!me) throw redirect({ to: '/login', search: { redirect: location.href }, replace: true })
    // OPS-05: an account that requires 2FA and has none sets it up before anything else.
    if (me.mfa.setupRequired) {
      throw redirect({
        to: '/two-factor-setup',
        search: { redirect: location.href },
        replace: true,
      })
    }
    // Before the first paint of the app, so it never flashes in the device's language.
    await applyUserLanguage(me.user.locale)
    return { me }
  },
  errorComponent: SessionErrorPage,
  // A slow first load (for example /me on a weak connection) shows BILO, but only after 400 ms so a
  // fast load never flashes it, and then for at least 600 ms so it does not blink (BRD-01).
  pendingComponent: () => <BiloLoading variant="fullScreen" />,
  pendingMs: 400,
  pendingMinMs: 600,
  component: AppLayout,
})

function AppLayout() {
  const me = useMe()
  const locale = me?.user.locale
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const company = useActiveCompany()
  // Signed in, the user's own language applies (PPL-05); a change in "Akun saya" lands here.
  useEffect(() => {
    void applyUserLanguage(locale)
  }, [locale])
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
