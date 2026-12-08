import type { PushSubscriptionInput } from '@/api/generated/model'
import { APP_NAME } from '@/app/brand'

/*
 * The service worker's push and click logic as plain functions (PLT-04, ADR 0013), so it can be
 * unit-tested without a service worker. `src/sw.ts` wires them to the worker's events, and the
 * app's push settings share the subscription helpers. This file uses only what both the DOM and
 * the WebWorker libraries have, and is type-checked with both.
 */

/**
 * The API paths the worker calls itself. The worker cannot load the generated client (it pulls in
 * the app's i18n and query code), so a unit test keeps these equal to the generated URLs.
 */
export const workerPaths = {
  pushConfig: '/api/v1/push/config',
  pushSubscriptions: '/api/v1/me/push-subscriptions',
  markRead: (id: string) => `/api/v1/notifications/${encodeURIComponent(id)}/read`,
}

/** The JSON body of a Web Push from erp-api (PLT-04 "Privacy"): at most 2 KB, already translated. */
export interface PushPayload {
  v: 1
  /** The notification's ID, to mark it read when it is opened. */
  id: string
  title: string
  body: string
  /** The app path to open, with the company code when it is about a company. */
  url: string
  /** A newer push with the same tag (for example the same request) replaces the older one. */
  tag: string | null
}

/** What the worker passes to `showNotification`. */
export interface NotificationToShow {
  title: string
  options: {
    body: string
    icon: string
    badge: string
    tag?: string
    data: NotificationData
  }
}

/** Stored on each notification, read back on click. */
export interface NotificationData {
  url: string
  id: string | null
}

/** Messages the worker sends to the app's windows. */
export type ServiceWorkerMessage =
  /** A push arrived: refresh the unread count and the approvals badge. */
  | { type: 'erp:push-received' }
  /** A notification was clicked while this window was open: go to its link. */
  | { type: 'erp:navigate'; url: string }
  /** The service worker hit an error: the window reports it (OPS-04), as the worker has no SDK. */
  | { type: 'erp:sw-error'; message: string; stack?: string }

/** The app icon in notifications, and the small monochrome badge on Android. */
export const NOTIFICATION_ICON = '/pwa-192x192.png'
export const NOTIFICATION_BADGE = '/pwa-64x64.png'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** The payload of a push, or `null` when it is not one of ours (wrong version or shape). */
export function parsePushPayload(data: unknown): PushPayload | null {
  if (!isRecord(data) || data.v !== 1) return null
  const { id, title, body, url, tag } = data
  if (typeof id !== 'string' || typeof title !== 'string' || typeof url !== 'string') return null
  return {
    v: 1,
    id,
    title,
    body: typeof body === 'string' ? body : '',
    url,
    tag: typeof tag === 'string' && tag !== '' ? tag : null,
  }
}

/**
 * A same-origin app path for a link, or `/` for anything else (another origin, a protocol-relative
 * URL, a malformed value). Keeps the hash and the query.
 */
export function safeAppPath(url: string, origin: string): string {
  try {
    const resolved = new URL(url, origin)
    if (resolved.origin !== origin) return '/'
    return `${resolved.pathname}${resolved.search}${resolved.hash}`
  } catch {
    return '/'
  }
}

/**
 * The notification for a push. Every push shows one, even a malformed one, because Safari stops
 * delivering to sites that receive pushes without showing a notification (PLT-04, iOS rules).
 */
export function notificationFor(payload: PushPayload | null, origin: string): NotificationToShow {
  const options = { icon: NOTIFICATION_ICON, badge: NOTIFICATION_BADGE }
  if (!payload) {
    return {
      title: APP_NAME,
      options: { ...options, body: '', data: { url: '/', id: null } },
    }
  }
  return {
    title: payload.title,
    options: {
      ...options,
      body: payload.body,
      ...(payload.tag && { tag: payload.tag }),
      data: { url: safeAppPath(payload.url, origin), id: payload.id },
    },
  }
}

/** The data stored on a clicked notification, with safe defaults for anything else. */
export function notificationDataOf(data: unknown, origin: string): NotificationData {
  if (!isRecord(data)) return { url: '/', id: null }
  return {
    url: typeof data.url === 'string' ? safeAppPath(data.url, origin) : '/',
    id: typeof data.id === 'string' ? data.id : null,
  }
}

/** The parts of a window client the click logic needs (a `WindowClient` in the worker). */
export interface AppWindow {
  url: string
  focused: boolean
  visibilityState: string
}

/**
 * The window a click should use: a focused one first, then a visible one, then any window of the
 * app. `undefined` when no window is open, so the worker opens one at the link.
 */
export function pickWindow<T extends AppWindow>(
  windows: readonly T[],
  origin: string,
): T | undefined {
  const ours = windows.filter((candidate) => {
    try {
      return new URL(candidate.url).origin === origin
    } catch {
      return false
    }
  })
  return (
    ours.find((candidate) => candidate.focused) ??
    ours.find((candidate) => candidate.visibilityState === 'visible') ??
    ours[0]
  )
}

/** Whether a message from the worker is one the app handles. */
/** The message that carries a service worker error to the open windows (OPS-04). */
export function swErrorMessage(error: unknown): ServiceWorkerMessage {
  if (error instanceof Error) {
    return {
      type: 'erp:sw-error',
      message: `${error.name}: ${error.message}`,
      ...(error.stack && { stack: error.stack }),
    }
  }
  return { type: 'erp:sw-error', message: String(error) }
}

export function isServiceWorkerMessage(data: unknown): data is ServiceWorkerMessage {
  if (!isRecord(data)) return false
  if (data.type === 'erp:push-received') return true
  if (data.type === 'erp:sw-error') {
    return (
      typeof data.message === 'string' &&
      (data.stack === undefined || typeof data.stack === 'string')
    )
  }
  return data.type === 'erp:navigate' && typeof data.url === 'string'
}

/** A VAPID public key (base64url, as `GET /push/config` sends it) as the bytes the browser takes. */
export function applicationServerKey(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = `${base64url}${'='.repeat((4 - (base64url.length % 4)) % 4)}`
  const binary = atob(padded.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = new Uint8Array(new ArrayBuffer(binary.length))
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

/** The endpoint and keys of a subscription, as `PUT /me/push-subscriptions` takes them. */
export function subscriptionParts(subscription: PushSubscription): PushSubscriptionInput | null {
  const json = subscription.toJSON()
  const p256dh = json.keys?.p256dh
  const auth = json.keys?.auth
  if (!json.endpoint || !p256dh || !auth) return null
  return { endpoint: json.endpoint, keys: { p256dh, auth } }
}
