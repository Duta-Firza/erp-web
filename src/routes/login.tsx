import { useQueryClient } from '@tanstack/react-query'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { safeRedirect } from '@/lib/safe-redirect'
import { type LoginNotice, LoginPage } from '@/modules/iam/login-page'
import { loadSession } from '@/modules/iam/session'

interface LoginSearch {
  /** Where to go after signing in. Only same-origin paths are honoured (see safeRedirect). */
  redirect?: string
  /** A message above the form, for example after a password reset (IAM-02). */
  notice?: LoginNotice
}

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    ...(typeof search.redirect === 'string' && { redirect: search.redirect }),
    ...(search.notice === 'password-reset' && { notice: search.notice }),
  }),
  // Already signed in: skip the form. If /me cannot be checked (offline), show the form anyway.
  beforeLoad: async ({ context, search }) => {
    const me = await loadSession(context.queryClient).catch(() => null)
    if (me) throw redirect({ href: safeRedirect(search.redirect), replace: true })
  },
  component: LoginRoute,
})

function LoginRoute() {
  const { redirect: target, notice } = Route.useSearch()
  const router = useRouter()
  const queryClient = useQueryClient()

  const onSignedIn = async () => {
    // Nothing cached before signing in may leak into the new session.
    queryClient.clear()
    await router.navigate({ href: safeRedirect(target), replace: true })
  }

  return <LoginPage onSignedIn={onSignedIn} notice={notice} />
}
