import { readStorage, storageKeys, writeStorage } from '@/lib/storage'
import { applicationServerKey } from '@/sw/push'

export { applicationServerKey, subscriptionParts } from '@/sw/push'

/*
 * Web Push on this device (PLT-04, ADR 0013): what the browser supports, the permission, and the
 * subscription. The server side (config, storing the subscription) goes through the generated API
 * client in the hooks that use these helpers.
 */

/** What this device can do about push notifications. */
export type PushSupport =
  /** Service worker, Push API and notifications: push can be turned on. */
  | 'supported'
  /** iOS or iPadOS in the browser: push works only once the app is on the Home Screen (16.4+). */
  | 'ios-not-installed'
  /** No Web Push in this browser. */
  | 'unsupported'

/** iPhone, iPod, or an iPad (which reports itself as a Mac with a touch screen). */
export function isIosDevice(nav: Navigator = navigator): boolean {
  return (
    /iPad|iPhone|iPod/.test(nav.userAgent) ||
    (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)
  )
}

/** Whether the app runs as an installed app (from the Home Screen or as a desktop app). */
export function isStandalone(win: Window = window): boolean {
  const iosStandalone = (win.navigator as Navigator & { standalone?: boolean }).standalone === true
  return iosStandalone || win.matchMedia?.('(display-mode: standalone)').matches === true
}

export function pushSupport(win: Window = window): PushSupport {
  const supported =
    'serviceWorker' in win.navigator && 'PushManager' in win && 'Notification' in win
  if (isIosDevice(win.navigator) && !isStandalone(win)) return 'ios-not-installed'
  return supported ? 'supported' : 'unsupported'
}

/** The notification permission, or `unsupported` without the Notifications API. */
export function notificationPermission(
  win: Window = window,
): NotificationPermission | 'unsupported' {
  return 'Notification' in win
    ? (win.Notification as typeof Notification).permission
    : 'unsupported'
}

/** Whether a subscription was made with this VAPID public key (it changes when keys rotate). */
export function madeWithKey(subscription: PushSubscription, base64url: string): boolean {
  const used = subscription.options.applicationServerKey
  if (!used) return false
  const expected = applicationServerKey(base64url)
  const actual = new Uint8Array(used)
  return (
    actual.length === expected.length && actual.every((byte, index) => byte === expected[index])
  )
}

/** The service worker's registration, if the app registered one (none in development). */
async function registration(): Promise<ServiceWorkerRegistration | undefined> {
  if (!('serviceWorker' in navigator)) return undefined
  return navigator.serviceWorker.getRegistration()
}

/** The active registration, waiting a little for a worker that is still installing. */
async function activeRegistration(): Promise<ServiceWorkerRegistration> {
  if (!(await registration())) throw new Error('No service worker')
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_resolve, reject) => {
      setTimeout(() => reject(new Error('The service worker is not active')), 10_000)
    }),
  ])
}

/** This browser profile's current push subscription, if any. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  const found = await registration()
  return (await found?.pushManager.getSubscription()) ?? null
}

/**
 * Subscribes this device with the server's public key. A subscription made with another key (after
 * a key rotation) is dropped first, because the browser refuses a second one.
 */
export async function subscribeDevice(vapidPublicKey: string): Promise<PushSubscription> {
  const ready = await activeRegistration()
  const existing = await ready.pushManager.getSubscription()
  if (existing && madeWithKey(existing, vapidPublicKey)) return existing
  await existing?.unsubscribe()
  return ready.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: applicationServerKey(vapidPublicKey),
  })
}

/** Unsubscribes this device in the browser. Returns the endpoint it had, if any. */
export async function unsubscribeDevice(): Promise<string | null> {
  const existing = await currentSubscription().catch(() => null)
  if (!existing) return null
  await existing.unsubscribe().catch(() => false)
  return existing.endpoint
}

const DAY_MS = 24 * 60 * 60 * 1000
const PROMPT_SNOOZE_MS = 30 * DAY_MS

/** Whether the push prompt card was put off ("Nanti saja") less than 30 days ago on this device. */
export function promptSnoozed(now = Date.now()): boolean {
  const until = Number(readStorage(storageKeys.pushPromptSnoozedUntil))
  return Number.isFinite(until) && until > now
}

export function snoozePrompt(now = Date.now()): void {
  writeStorage(storageKeys.pushPromptSnoozedUntil, String(now + PROMPT_SNOOZE_MS))
}

/** Whether this device compared its subscription with the server in the last day (PLT-04). */
export function checkedRecently(now = Date.now()): boolean {
  const last = Number(readStorage(storageKeys.pushCheckedAt))
  return Number.isFinite(last) && now - last < DAY_MS
}

export function markChecked(now = Date.now()): void {
  writeStorage(storageKeys.pushCheckedAt, String(now))
}
