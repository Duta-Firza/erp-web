import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { onSessionExpired, whileEndingSession } from './session-events'

const SESSION_EXPIRED_TOAST_ID = 'session-expired'

/**
 * Reacts to the session-expired signal (IAM-01): drops every cached response (they belong to the
 * old session), says why with a toast, and opens the login page with a redirect back to where the
 * user was. Mounted once, in the root route.
 */
export function SessionExpiryHandler() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { t } = useTranslation('iam')

  useEffect(
    () =>
      onSessionExpired(() => {
        const { pathname, href } = router.state.location
        if (pathname === '/login') return
        void whileEndingSession(async () => {
          await queryClient.cancelQueries()
          queryClient.clear()
          toast.info(t('session.expired'), { id: SESSION_EXPIRED_TOAST_ID })
          await router.navigate({ to: '/login', search: { redirect: href }, replace: true })
        })
      }),
    [router, queryClient, t],
  )

  return null
}
