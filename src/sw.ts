/// <reference lib="webworker" />
/*
 * The app's service worker (ADR 0013), built by vite-plugin-pwa with the `injectManifest` strategy.
 * It keeps what the generated worker did (the precache, the offline app shell that never answers
 * `/api`, and the SKIP_WAITING message behind the update prompt) and adds Web Push (PLT-04). The
 * logic lives in `src/sw/push.ts` as plain functions with unit tests.
 */
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import type { PushConfig } from './api/generated/model'
import {
  applicationServerKey,
  isServiceWorkerMessage,
  notificationDataOf,
  notificationFor,
  parsePushPayload,
  pickWindow,
  type ServiceWorkerMessage,
  subscriptionParts,
  swErrorMessage,
  workerPaths,
} from './sw/push'

declare const self: ServiceWorkerGlobalScope

// The app shell: every built asset, injected at build time (see `injectManifest` in vite.config.ts).
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
// SPA: unknown navigations get the app shell, but never API calls.
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), {
    denylist: [/^\/api(?:\/|$)/],
  }),
)

// `registerType: 'prompt'`: a new worker waits until the user accepts the update toast.
self.addEventListener('message', (event) => {
  const data: unknown = event.data
  if (typeof data === 'object' && data !== null && 'type' in data && data.type === 'SKIP_WAITING') {
    void self.skipWaiting()
  }
})

async function appWindows(): Promise<readonly WindowClient[]> {
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true })
}

function send(target: Client, message: ServiceWorkerMessage): void {
  if (isServiceWorkerMessage(message)) target.postMessage(message)
}

/**
 * The worker has no Sentry SDK (it would grow sw.js): its errors go to the open app windows, which
 * report them with `source: service-worker` (OPS-04). With no window open, the error is lost.
 */
async function reportToWindows(error: unknown): Promise<void> {
  const message = swErrorMessage(error)
  for (const window of await appWindows()) send(window, message)
}

function readPushData(event: PushEvent): unknown {
  try {
    return event.data?.json()
  } catch {
    return null
  }
}

self.addEventListener('push', (event) => {
  const origin = self.location.origin
  const { title, options } = notificationFor(parsePushPayload(readPushData(event)), origin)
  event.waitUntil(
    (async () => {
      // Open windows refresh their counts.
      for (const window of await appWindows()) send(window, { type: 'erp:push-received' })
      await self.registration.showNotification(title, options)
      // A plain badge on the app icon; the app sets the real count while it runs. After the
      // notification: it needs the notification permission anyway.
      await self.navigator.setAppBadge?.().catch(() => undefined)
    })().catch(reportToWindows),
  )
})

/** Marks a notification read, as opening it in the app does (PLT-04). Best effort. */
async function markRead(id: string): Promise<void> {
  await fetch(workerPaths.markRead(id), { method: 'POST', credentials: 'same-origin' }).catch(
    () => undefined,
  )
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const origin = self.location.origin
  const { url, id } = notificationDataOf(event.notification.data, origin)
  event.waitUntil(
    (async () => {
      if (id) await markRead(id)
      const window = pickWindow(await appWindows(), origin)
      if (!window) {
        await self.clients.openWindow(url)
        return
      }
      await window.focus()
      // The app's router navigates without reloading the page (src/app/service-worker-messages.tsx).
      send(window, { type: 'erp:navigate', url })
    })().catch(reportToWindows),
  )
})

/** The server's VAPID public key, or null when push is off. */
async function serverKey(): Promise<Uint8Array<ArrayBuffer> | null> {
  const response = await fetch(workerPaths.pushConfig, { credentials: 'same-origin' })
  if (!response.ok) return null
  const config = (await response.json()) as PushConfig
  return config.enabled && config.vapidPublicKey
    ? applicationServerKey(config.vapidPublicKey)
    : null
}

/** `pushsubscriptionchange` is not in TypeScript's WebWorker library yet. */
interface PushSubscriptionChange extends ExtendableEvent {
  readonly oldSubscription?: PushSubscription | null
  readonly newSubscription?: PushSubscription | null
}

/** The browser replaced or dropped the subscription: subscribe again and tell the API. */
async function resubscribe(change: PushSubscriptionChange): Promise<void> {
  const key = change.oldSubscription?.options.applicationServerKey ?? (await serverKey())
  if (!key) return
  const subscription =
    change.newSubscription ??
    (await self.registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    }))
  const body = subscriptionParts(subscription)
  if (!body) return
  await fetch(workerPaths.pushSubscriptions, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

self.addEventListener('pushsubscriptionchange', (event) => {
  const change = event as PushSubscriptionChange
  change.waitUntil(resubscribe(change).catch(reportToWindows))
})
