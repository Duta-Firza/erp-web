import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useLogout } from '@/api/generated/endpoints/auth/auth'
import { problemMessage } from '@/api/problem-message'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { clearQueueForUser, queuedCountForUser } from '@/modules/attendance/offline/offline-queue'
import { unsubscribeDevice } from '@/modules/platform/notifications/push-device'
import { isUnauthenticated, useMe } from './session'
import { whileEndingSession } from './session-events'

/**
 * Signs out (IAM-01): revokes the session in the API, drops every cached response and opens the
 * login page. A 401 means the session had already ended, which is just as good.
 */
export function useSignOut() {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const router = useRouter()
  const logout = useLogout({ mutation: { meta: { ignoreUnauthenticated: true } } })

  const signOut = async () => {
    try {
      await logout.mutateAsync()
    } catch (error) {
      if (!isUnauthenticated(error)) {
        toast.error(problemMessage(tc, error))
        return
      }
    }
    // The server already drops the session's push subscriptions; the browser forgets it too, so a
    // shared device stops receiving them (PLT-04).
    await unsubscribeDevice().catch(() => null)
    await whileEndingSession(async () => {
      await queryClient.cancelQueries()
      queryClient.clear()
      await router.navigate({ to: '/login', replace: true })
    })
    toast.success(t('logout.done'))
  }

  return { signOut, isPending: logout.isPending }
}

interface SignOutConfirmProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * "Sign out?" confirmation: a bottom sheet on mobile, an alert dialog from 768px. With clock events
 * still waiting on the device (ATT-06), it warns that signing out removes them.
 */
export function SignOutConfirm({ open, onOpenChange }: SignOutConfirmProps) {
  const { t } = useTranslation('iam')
  const { signOut } = useSignOut()
  const me = useMe()
  const userId = me?.user.id
  const [queued, setQueued] = useState(0)

  useEffect(() => {
    if (open && userId) void queuedCountForUser(userId).then(setQueued)
  }, [open, userId])

  return (
    <ConfirmSheet
      open={open}
      onOpenChange={onOpenChange}
      title={queued > 0 ? t('logout.queuedTitle', { count: queued }) : t('logout.confirmTitle')}
      description={queued > 0 ? t('logout.queuedDescription') : t('logout.confirmDescription')}
      confirmLabel={queued > 0 ? t('logout.queuedConfirm') : t('logout.action')}
      destructive
      onConfirm={() => {
        void (async () => {
          // The queue is keyed by user: confirming clears it from this device.
          if (queued > 0 && userId) await clearQueueForUser(userId)
          await signOut()
        })()
      }}
    />
  )
}
