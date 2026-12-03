import { useEffect } from 'react'
import {
  getPushConfig,
  registerMyPushSubscription,
} from '@/api/generated/endpoints/notifications/notifications'
import {
  checkedRecently,
  currentSubscription,
  markChecked,
  notificationPermission,
  pushSupport,
  subscribeDevice,
  subscriptionParts,
} from './push-device'

/**
 * At start, at most once a day per device (PLT-04): when this browser has a push subscription,
 * subscribe again with the server's current key if it changed (a key rotation), and store it for
 * this session, so a device that signed in again keeps its notifications. A device whose push was
 * turned off has no subscription and is left alone.
 */
export async function syncPushSubscription(): Promise<void> {
  if (pushSupport() !== 'supported' || notificationPermission() !== 'granted') return
  if (checkedRecently()) return
  const existing = await currentSubscription()
  if (!existing) {
    markChecked()
    return
  }
  const config = await getPushConfig()
  if (!config.enabled || !config.vapidPublicKey) return
  const subscription = await subscribeDevice(config.vapidPublicKey)
  const parts = subscriptionParts(subscription)
  if (parts) await registerMyPushSubscription(parts)
  markChecked()
}

/** Runs the daily check once per signed-in app start. Failures wait for the next start. */
export function usePushSync(signedIn: boolean): void {
  useEffect(() => {
    if (signedIn) void syncPushSubscription().catch(() => undefined)
  }, [signedIn])
}
