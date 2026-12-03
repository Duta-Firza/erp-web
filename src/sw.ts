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
import {
  isServiceWorkerMessage,
  notificationDataOf,
  notificationFor,
  parsePushPayload,
  pickWindow,
  type ServiceWorkerMessage,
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
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const origin = self.location.origin
  const { url } = notificationDataOf(event.notification.data, origin)
  event.waitUntil(
    (async () => {
      const window = pickWindow(await appWindows(), origin)
      if (!window) {
        await self.clients.openWindow(url)
        return
      }
      await window.focus()
      // The app's router navigates without reloading the page (see src/app/sw-messages.ts).
      send(window, { type: 'erp:navigate', url })
    })(),
  )
})
