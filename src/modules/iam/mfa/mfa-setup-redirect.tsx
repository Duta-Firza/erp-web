import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { onMfaSetupRequired } from '../session-events'

const SETUP_PATH = '/two-factor-setup'

/**
 * Reacts to `403 MFA_SETUP_REQUIRED` from any API call (OPS-05): opens the forced 2FA setup with a
 * redirect back to where the user was. Covers sessions that become restricted while the app is
 * open (a role granted, or this feature's release). Mounted once, in the root route.
 */
export function MfaSetupRedirect() {
  const router = useRouter()

  useEffect(
    () =>
      onMfaSetupRequired(() => {
        const { pathname, href } = router.state.location
        if (pathname === SETUP_PATH || pathname === '/login') return
        void router.navigate({ to: SETUP_PATH, search: { redirect: href }, replace: true })
      }),
    [router],
  )

  return null
}
