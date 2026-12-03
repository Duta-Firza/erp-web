import { describe, expect, it } from 'vitest'
import {
  applicationServerKey,
  checkedRecently,
  isIosDevice,
  madeWithKey,
  markChecked,
  promptSnoozed,
  pushSupport,
  snoozePrompt,
  subscriptionParts,
} from './push-device'

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const IPAD_AS_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36'

function fakeWindow({
  userAgent,
  maxTouchPoints = 0,
  standalone = false,
  push = true,
}: {
  userAgent: string
  maxTouchPoints?: number
  standalone?: boolean
  push?: boolean
}): Window {
  const navigator = { userAgent, maxTouchPoints, ...(push && { serviceWorker: {} }) }
  return {
    navigator,
    matchMedia: (query: string) => ({ matches: standalone && query.includes('standalone') }),
    ...(push && { PushManager: class {}, Notification: { permission: 'default' } }),
  } as unknown as Window
}

describe('isIosDevice', () => {
  it('knows iPhones and iPads that report themselves as a Mac', () => {
    expect(isIosDevice(fakeWindow({ userAgent: IPHONE }).navigator)).toBe(true)
    expect(isIosDevice(fakeWindow({ userAgent: IPAD_AS_MAC, maxTouchPoints: 5 }).navigator)).toBe(
      true,
    )
    expect(isIosDevice(fakeWindow({ userAgent: IPAD_AS_MAC }).navigator)).toBe(false)
    expect(isIosDevice(fakeWindow({ userAgent: ANDROID }).navigator)).toBe(false)
  })
})

describe('pushSupport', () => {
  it('asks iOS users to install the app first', () => {
    expect(pushSupport(fakeWindow({ userAgent: IPHONE, push: false }))).toBe('ios-not-installed')
  })

  it('supports an installed iOS app with the Push API', () => {
    expect(pushSupport(fakeWindow({ userAgent: IPHONE, standalone: true }))).toBe('supported')
  })

  it('supports browsers with the service worker, Push and Notifications APIs', () => {
    expect(pushSupport(fakeWindow({ userAgent: ANDROID }))).toBe('supported')
    expect(pushSupport(fakeWindow({ userAgent: ANDROID, push: false }))).toBe('unsupported')
  })
})

describe('applicationServerKey', () => {
  it('decodes a base64url key', () => {
    expect([...applicationServerKey('AQID_-8')]).toEqual([1, 2, 3, 255, 239])
  })
})

describe('madeWithKey', () => {
  const subscription = (key: ArrayBuffer | null) =>
    ({ options: { applicationServerKey: key } }) as unknown as PushSubscription

  it('compares the key the subscription was made with', () => {
    const key = applicationServerKey('AQID').buffer
    expect(madeWithKey(subscription(key), 'AQID')).toBe(true)
    expect(madeWithKey(subscription(key), 'AQIE')).toBe(false)
    expect(madeWithKey(subscription(null), 'AQID')).toBe(false)
  })
})

describe('subscriptionParts', () => {
  it('takes the endpoint and both keys', () => {
    const subscription = {
      toJSON: () => ({
        endpoint: 'https://fcm.googleapis.com/x',
        keys: { p256dh: 'p', auth: 'a' },
      }),
    } as unknown as PushSubscription
    expect(subscriptionParts(subscription)).toEqual({
      endpoint: 'https://fcm.googleapis.com/x',
      keys: { p256dh: 'p', auth: 'a' },
    })
  })

  it('refuses a subscription without its keys', () => {
    const subscription = {
      toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/x', keys: {} }),
    } as unknown as PushSubscription
    expect(subscriptionParts(subscription)).toBeNull()
  })
})

describe('the prompt snooze and the daily check', () => {
  it('hides the prompt for 30 days', () => {
    const now = Date.UTC(2026, 11, 3)
    expect(promptSnoozed(now)).toBe(false)
    snoozePrompt(now)
    expect(promptSnoozed(now + 29 * 24 * 3600 * 1000)).toBe(true)
    expect(promptSnoozed(now + 31 * 24 * 3600 * 1000)).toBe(false)
  })

  it('checks the subscription at most once a day', () => {
    const now = Date.UTC(2026, 11, 3)
    expect(checkedRecently(now)).toBe(false)
    markChecked(now)
    expect(checkedRecently(now + 23 * 3600 * 1000)).toBe(true)
    expect(checkedRecently(now + 25 * 3600 * 1000)).toBe(false)
  })
})
