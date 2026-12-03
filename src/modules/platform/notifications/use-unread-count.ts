import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import {
  getGetUnreadNotificationCountQueryKey,
  getListNotificationsQueryKey,
  useGetUnreadNotificationCount,
} from '@/api/generated/endpoints/notifications/notifications'
import { onPushReceived } from '@/app/service-worker-messages'
import { isStandalone } from './push-device'

/** How often the unread count refreshes while the app is visible (PLT-04). */
export const UNREAD_REFRESH_MS = 60_000

/**
 * The signed-in user's unread notifications across the group and every company they can open
 * (PLT-04). It refreshes when the app regains focus, every 60 seconds while visible, and when the
 * service worker reports a push. While an installed app runs, its icon shows the count (Badging
 * API, where it exists).
 */
export function useUnreadCount(): number | undefined {
  const queryClient = useQueryClient()
  const query = useGetUnreadNotificationCount({
    query: { refetchInterval: UNREAD_REFRESH_MS, refetchIntervalInBackground: false },
  })
  const count = query.data?.count

  useEffect(
    () =>
      onPushReceived(() => {
        void queryClient.invalidateQueries({ queryKey: getGetUnreadNotificationCountQueryKey() })
        void queryClient.invalidateQueries({ queryKey: getListNotificationsQueryKey() })
      }),
    [queryClient],
  )

  // The icon badge exists only for an installed app, so it is set only there.
  useEffect(() => {
    if (count === undefined || !isStandalone()) return
    if (count > 0) void navigator.setAppBadge?.(count).catch(() => undefined)
    else void navigator.clearAppBadge?.().catch(() => undefined)
  }, [count])

  return count
}
