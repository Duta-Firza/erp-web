import { useQueryClient } from '@tanstack/react-query'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { applyUserLanguage } from '@/i18n'
import { safeRedirect } from '@/lib/safe-redirect'
import { TwoFactorSetupPage } from '@/modules/iam/mfa/two-factor-setup-page'
import { fetchFreshSession } from '@/modules/iam/session'
import { SessionErrorPage } from '@/modules/iam/session-error-page'

interface TwoFactorSetupSearch {
  /** Where to go once 2FA is on. Only same-origin paths are honoured (see safeRedirect). */
  redirect?: string
}

/**
 * The forced 2FA setup (OPS-05). It needs a session, but sits outside `_app` (no shell, no company):
 * the app's own requests answer `403 MFA_SETUP_REQUIRED` until the setup is done. `/me` is read
 * fresh, so a stale cache can never bounce between here and the app.
 */
export const Route = createFileRoute('/two-factor-setup')({
  validateSearch: (search: Record<string, unknown>): TwoFactorSetupSearch => ({
    ...(typeof search.redirect === 'string' && { redirect: search.redirect }),
  }),
  beforeLoad: async ({ context, location, search }) => {
    const me = await fetchFreshSession(context.queryClient)
    if (!me) throw redirect({ to: '/login', search: { redirect: location.href }, replace: true })
    if (!me.mfa.setupRequired) {
      throw redirect({ href: safeRedirect(search.redirect), replace: true })
    }
    // The user's own language (PPL-05), loaded before the page renders (OPS-07).
    await applyUserLanguage(me.user.locale)
    return { me }
  },
  errorComponent: SessionErrorPage,
  component: TwoFactorSetupRoute,
})

function TwoFactorSetupRoute() {
  const { t } = useTranslation('iam')
  const { redirect: target } = Route.useSearch()
  const router = useRouter()
  const queryClient = useQueryClient()

  const onFinished = async () => {
    // Requests refused before the setup must not linger: the app starts fresh, as after sign-in.
    queryClient.clear()
    toast.success(t('mfa.setup.done'))
    await router.navigate({ href: safeRedirect(target), replace: true })
  }

  return <TwoFactorSetupPage onFinished={onFinished} />
}
