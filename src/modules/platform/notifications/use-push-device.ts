import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  deleteMyPushSubscription,
  getListMyPushSubscriptionsQueryKey,
  registerMyPushSubscription,
  sendMyTestPush,
  useGetPushConfig,
  useListMyPushSubscriptions,
} from '@/api/generated/endpoints/notifications/notifications'
import { problemMessage } from '@/api/problem-message'
import {
  currentSubscription,
  notificationPermission,
  type PushSupport,
  pushSupport,
  subscribeDevice,
  subscriptionParts,
  unsubscribeDevice,
} from './push-device'

/** What the card "Notifikasi push di perangkat ini" shows (PLT-04). */
export type PushDeviceState =
  | 'loading'
  /** The server has no VAPID keys: "Notifikasi push belum tersedia." */
  | 'server-disabled'
  | Exclude<PushSupport, 'supported'>
  /** The user blocked notifications for the app. */
  | 'denied'
  | 'off'
  | 'on'

/**
 * Push on this device: its state from the browser (support, permission, subscription) and the
 * server (config, the subscription of this session), with the actions of the card.
 */
export function usePushDevice({ prompt = false }: { prompt?: boolean } = {}) {
  const { t } = useTranslation('platform')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const support = pushSupport()
  const [permission, setPermission] = useState(notificationPermission)
  // The server is asked only on a device that can do push (and, for the prompt, still undecided).
  const asks = support === 'supported' && (!prompt || permission === 'default')
  const config = useGetPushConfig({ query: { enabled: asks, staleTime: 5 * 60_000 } })
  const enabled = config.data?.enabled === true
  // The prompt card needs no device list.
  const subscriptions = useListMyPushSubscriptions({ query: { enabled: enabled && !prompt } })
  const [browserSubscription, setBrowserSubscription] = useState<PushSubscription | null>()
  const [busy, setBusy] = useState(false)

  const readBrowser = useCallback(() => {
    if (support !== 'supported') {
      setBrowserSubscription(null)
      return
    }
    void currentSubscription()
      .catch(() => null)
      .then(setBrowserSubscription)
  }, [support])
  useEffect(readBrowser, [readBrowser])

  const current = subscriptions.data?.find((subscription) => subscription.current)
  const state: PushDeviceState = (() => {
    if (support !== 'supported') return support
    if (config.isPending) return 'loading'
    if (!enabled) return 'server-disabled'
    if (permission === 'denied') return 'denied'
    if (subscriptions.isPending || browserSubscription === undefined) return 'loading'
    return permission === 'granted' && browserSubscription && current ? 'on' : 'off'
  })()

  const refresh = async () => {
    readBrowser()
    await queryClient.invalidateQueries({ queryKey: getListMyPushSubscriptionsQueryKey() })
  }

  /** "Aktifkan": asks for the permission (only after this tap), subscribes, stores it. */
  const enable = async () => {
    const key = config.data?.vapidPublicKey
    if (!key) return
    setBusy(true)
    try {
      const answer = await Notification.requestPermission()
      setPermission(answer)
      if (answer !== 'granted') {
        if (answer === 'default') toast.error(t('notifications.push.notGranted'))
        return
      }
      const parts = subscriptionParts(await subscribeDevice(key))
      if (!parts) throw new Error('Incomplete subscription')
      await registerMyPushSubscription(parts)
      await refresh()
      toast.success(t('notifications.push.enabled'))
    } catch (error) {
      toast.error(
        error instanceof Error && !('code' in error)
          ? t('notifications.push.failed')
          : problemMessage(tc, error),
      )
    } finally {
      setBusy(false)
    }
  }

  /** "Nonaktifkan di perangkat ini": the server forgets it, and the browser unsubscribes. */
  const disable = async () => {
    setBusy(true)
    try {
      if (current) await deleteMyPushSubscription(current.id)
      await unsubscribeDevice()
      await refresh()
      toast.success(t('notifications.push.disabled'))
    } catch (error) {
      toast.error(problemMessage(tc, error))
    } finally {
      setBusy(false)
    }
  }

  const test = async () => {
    if (!current) return
    setBusy(true)
    try {
      await sendMyTestPush(current.id)
      toast.success(t('notifications.push.testSent'))
    } catch (error) {
      toast.error(problemMessage(tc, error))
    } finally {
      setBusy(false)
    }
  }

  /** Removes another device (or this one) from the list. */
  const remove = async (id: string) => {
    try {
      await deleteMyPushSubscription(id)
      if (id === current?.id) await unsubscribeDevice()
      await refresh()
      toast.success(t('notifications.push.removed'))
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
  }

  return {
    state,
    busy,
    subscriptions,
    enable,
    disable,
    test,
    remove,
    /** Whether the push prompt card may ask (supported, undecided, server ready). */
    canPrompt: enabled && support === 'supported' && permission === 'default',
  }
}
