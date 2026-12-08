import { onlineManager } from '@tanstack/react-query'
import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { useEffect } from 'react'
import { isApiProblem } from '@/api/problem'
import { SignedInShell } from '@/app/signed-in-shell'
import { BiloLoading } from '@/components/bilo/bilo-loading'
import { applyUserLanguage, loadNamespace } from '@/i18n'
import { loadSession, useMe } from '@/modules/iam/session'
import { SessionErrorPage } from '@/modules/iam/session-error-page'
import { deactivateCompany } from '@/modules/org/active-company'

/**
 * "Bantuan" (OPS-06): guides for signed-in people, in the signed-in shell, outside any company (no
 * `X-Company-Id`). Unlike the rest of the app it also opens offline, even after a reload: the
 * guides and their strings are precached, so without a connection the session is not checked and
 * the pages show without the personal parts ("Untuk kamu" falls back to everyone's topics).
 */
export const Route = createFileRoute('/help')({
  beforeLoad: async ({ context, location }) => {
    deactivateCompany()
    // TanStack's online state starts as online, so the browser's own flag is read too.
    if (!navigator.onLine || !onlineManager.isOnline()) return
    const me = await loadSession(context.queryClient).catch((error: unknown) => {
      if (isApiProblem(error) && error.code === 'NETWORK_ERROR') return undefined
      throw error
    })
    if (me === null) {
      throw redirect({ to: '/login', search: { redirect: location.href }, replace: true })
    }
    if (me) await applyUserLanguage(me.user.locale)
  },
  loader: () => loadNamespace('help'),
  errorComponent: SessionErrorPage,
  pendingComponent: () => <BiloLoading variant="fullScreen" />,
  pendingMs: 400,
  pendingMinMs: 600,
  component: HelpLayout,
})

function HelpLayout() {
  const locale = useMe()?.user.locale
  // The user's own language applies here too (PPL-05).
  useEffect(() => {
    void applyUserLanguage(locale)
  }, [locale])
  return (
    <SignedInShell>
      <Outlet />
    </SignedInShell>
  )
}
