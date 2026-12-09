import type { Page } from '@playwright/test'
import { meFixtures } from '../src/test/fixtures'
import { notificationFixtures, pushSubscriptionFixtures } from '../src/test/fixtures/notifications'
import type { MockApi } from './support/api'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// PLT-04: the bell, the notification list, the settings and push on this device.

function isPhone(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) < 768
}

function giveNotifications(api: MockApi, userId: string) {
  api.notificationStates.set(userId, {
    notifications: notificationFixtures(),
    preferences: [],
    pushSubscriptions: [],
  })
}

/** Opens the full list: the bell links to it on phones, its panel's "Lihat semua" elsewhere. */
async function openList(page: Page, bellName: string) {
  if (isPhone(page)) {
    await page.getByRole('link', { name: bellName }).click()
  } else {
    await page.getByRole('button', { name: bellName }).click()
    const panel = page.getByRole('dialog')
    await expect(panel.getByText('Persetujuan baru')).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await panel.getByRole('link', { name: 'Lihat semua' }).click()
  }
  await expect(page).toHaveURL('/notifications')
  await expect(page.getByRole('heading', { level: 1, name: 'Notifikasi' })).toBeVisible()
}

test('the bell counts unread notifications, and "Tandai semua dibaca" clears them', async ({
  page,
  api,
}) => {
  giveNotifications(api, meFixtures.superAdmin.user.id)
  await page.goto('/df')
  await openList(page, 'Notifikasi, 2 belum dibaca')

  const list = page.getByRole('list', { name: 'Daftar notifikasi' })
  await expect(list.getByRole('listitem')).toHaveCount(3)
  await expect(list.getByRole('listitem').first()).toContainText('Belum dibaca')
  await expectNoHorizontalOverflow(page)

  await page.getByRole('radio', { name: 'Belum dibaca' }).check({ force: true })
  await expect(list.getByRole('listitem')).toHaveCount(2)

  await page.getByRole('button', { name: 'Tandai semua dibaca' }).click()
  await expect(page.getByText('Sip, semua notifikasi sudah ditandai dibaca.')).toBeVisible()
  await expect(page.getByText('Semua beres! Tidak ada notifikasi yang belum dibaca.')).toBeVisible()
  const bell = isPhone(page)
    ? page.getByRole('link', { name: 'Notifikasi', exact: true })
    : page.getByRole('button', { name: 'Notifikasi', exact: true })
  await expect(bell).toBeVisible()
  expect(api.requestsTo('POST', '/api/v1/notifications/read-all')).toHaveLength(1)
})

test('the list and its settings have different names, and the list links to the settings', async ({
  page,
  api,
}) => {
  giveNotifications(api, meFixtures.superAdmin.user.id)
  await page.goto('/df')
  await openList(page, 'Notifikasi, 2 belum dibaca')

  await page.getByRole('link', { name: 'Pengaturan notifikasi' }).click()
  await expect(page).toHaveURL('/account/notifications')
  await expect(page.getByRole('heading', { level: 1, name: 'Pengaturan notifikasi' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('Siti, in DF, opens a DF18 notification and lands in DF18', async ({ page, api }) => {
  api.me = api.accounts['siti@example.test'] ?? null
  giveNotifications(api, meFixtures.companyAdmin.user.id)
  await page.goto('/df')
  await openList(page, 'Notifikasi, 2 belum dibaca')

  const first = page.getByRole('list', { name: 'Daftar notifikasi' }).getByRole('listitem').first()
  await expect(first).toContainText('DF18')
  await first.getByRole('link').click()

  await expect(page).toHaveURL('/df18/attendance')
  await expect(page.getByRole('heading', { level: 1, name: 'Absensi' })).toBeVisible()
  expect(
    api.requestsTo('POST', '/api/v1/notifications/01938000-0000-7000-8000-00000000f001/read'),
  ).toHaveLength(1)
})

test('notification settings save each switch at once', async ({ page, api }) => {
  await page.goto('/account/notifications')
  await expect(page.getByRole('heading', { level: 1, name: 'Pengaturan notifikasi' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Persetujuan' })).toBeVisible()
  await expectNoHorizontalOverflow(page)

  const email = page.getByRole('switch', {
    name: 'Email untuk Pengajuan baru menunggu persetujuanmu',
  })
  await expect(email).toBeChecked()
  await email.click()
  await expect(page.getByText('Pengaturan notifikasi sudah disimpan.')).toBeVisible()
  await expect(email).not.toBeChecked()
  const state = api.notificationStates.get(meFixtures.superAdmin.user.id)
  expect(state?.preferences.find((item) => item.type === 'approval.requested')?.email.value).toBe(
    false,
  )
})

interface PushMock {
  permission?: NotificationPermission
  /** Leaves out the Push API (a browser without Web Push). */
  unsupported?: boolean
  /** An iPhone browser that has not installed the app. */
  ios?: boolean
  /** This browser already has a subscription. */
  subscribed?: boolean
}

/** Replaces the browser's Notifications and Push APIs and the service worker before the app loads. */
async function mockPush(page: Page, options: PushMock) {
  await page.addInitScript((mock: PushMock) => {
    if (mock.ios) {
      Object.defineProperty(Navigator.prototype, 'userAgent', {
        get: () =>
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      })
    }
    if (mock.unsupported || mock.ios) {
      Reflect.deleteProperty(window, 'PushManager')
      return
    }
    let permission = mock.permission ?? 'default'
    Object.defineProperty(Notification, 'permission', { get: () => permission })
    Notification.requestPermission = async () => {
      permission = 'granted'
      return permission
    }
    const subscription = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/e2e-device',
      options: { applicationServerKey: null },
      toJSON: () => ({
        endpoint: 'https://fcm.googleapis.com/fcm/send/e2e-device',
        keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) },
      }),
      unsubscribe: async () => {
        current = null
        return true
      },
    }
    let current: typeof subscription | null = mock.subscribed ? subscription : null
    const registration = {
      pushManager: {
        getSubscription: async () => current,
        subscribe: async () => {
          current = subscription
          return subscription
        },
      },
    }
    Object.defineProperty(navigator.serviceWorker, 'getRegistration', {
      value: async () => registration,
    })
    Object.defineProperty(navigator.serviceWorker, 'ready', {
      get: () => Promise.resolve(registration),
    })
  }, options)
}

const pushCard = (page: Page) =>
  page.getByRole('region', { name: 'Notifikasi push di perangkat ini' })

test.describe('push on this device', () => {
  test('is offered, turned on, tested and turned off', async ({ page, api }) => {
    api.notificationStates.set(meFixtures.superAdmin.user.id, {
      notifications: [],
      preferences: [],
      pushSubscriptions: pushSubscriptionFixtures(),
    })
    await mockPush(page, { permission: 'default' })
    await page.goto('/account/notifications')
    const card = pushCard(page)
    await expect(card).toContainText('Aktifkan supaya perangkat ini memberi tahu kamu')
    await card.getByRole('button', { name: 'Aktifkan' }).click()
    await expect(page.getByText('Sip, notifikasi push aktif di perangkat ini.')).toBeVisible()
    await expect(card).toContainText('Aktif di perangkat ini.')
    expect(api.requestsTo('PUT', '/api/v1/me/push-subscriptions')).toHaveLength(1)

    const devices = page.getByRole('heading', { name: 'Perangkat dengan notifikasi push' })
    await expect(devices).toBeVisible()
    await expect(page.getByText('Chrome · Android')).toBeVisible()
    await expect(page.getByText('Perangkat ini', { exact: true })).toBeVisible()
    await expectNoHorizontalOverflow(page)

    await card.getByRole('button', { name: 'Kirim notifikasi uji' }).click()
    await expect(page.getByText('Notifikasi uji sudah dikirim ke perangkat ini.')).toBeVisible()

    await card.getByRole('button', { name: 'Nonaktifkan di perangkat ini' }).click()
    await expect(page.getByText('Notifikasi push dinonaktifkan di perangkat ini.')).toBeVisible()
    await expect(card.getByRole('button', { name: 'Aktifkan' })).toBeVisible()
  })

  test('explains a blocked permission', async ({ page }) => {
    await mockPush(page, { permission: 'denied' })
    await page.goto('/account/notifications')
    await expect(pushCard(page)).toContainText('Notifikasi diblokir untuk BILO.')
  })

  test('says when the browser has no Web Push', async ({ page }) => {
    await mockPush(page, { unsupported: true })
    await page.goto('/account/notifications')
    await expect(pushCard(page)).toContainText('Peramban ini tidak mendukung notifikasi push.')
  })

  test('shows iOS users how to install the app first', async ({ page }) => {
    await mockPush(page, { ios: true })
    await page.goto('/account/notifications')
    const card = pushCard(page)
    await expect(card).toContainText('setelah BILO ditambahkan ke Layar Utama')
    await card.getByRole('button', { name: 'Cara memasang' }).click()
    const guide = page.getByRole('dialog', { name: 'Pasang BILO di Layar Utama' })
    await expect(guide).toContainText('Tambahkan ke Layar Utama')
    await expectNoHorizontalOverflow(page)
  })

  test('says when the server has no push yet', async ({ page, api }) => {
    api.pushEnabled = false
    await mockPush(page, { permission: 'default' })
    await page.goto('/account/notifications')
    await expect(pushCard(page)).toContainText('Notifikasi push belum tersedia.')
  })

  test('shows as on for a subscribed device', async ({ page, api }) => {
    api.notificationStates.set(meFixtures.superAdmin.user.id, {
      notifications: [],
      preferences: [],
      pushSubscriptions: [
        {
          id: '01938000-0000-7000-8000-00000000e001',
          current: true,
          device: { label: 'Chrome · Linux', kind: 'desktop' },
          createdAt: new Date().toISOString(),
          lastSuccessAt: null,
        },
      ],
    })
    await mockPush(page, { permission: 'granted', subscribed: true })
    await page.goto('/account/notifications')
    await expect(pushCard(page)).toContainText('Aktif di perangkat ini.')
  })

  test('the Home prompt turns push on, or waits 30 days after "Nanti saja"', async ({
    page,
    api,
  }) => {
    await mockPush(page, { permission: 'default' })
    await page.goto('/df')
    const prompt = page.getByRole('region', { name: 'Aktifkan notifikasi' })
    await expect(prompt).toContainText(
      'Aktifkan notifikasi supaya kamu langsung tahu saat ada pengajuan baru.',
    )
    await expectNoHorizontalOverflow(page)
    await prompt.getByRole('button', { name: 'Nanti saja' }).click()
    await expect(prompt).toBeHidden()
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()
    await expect(prompt).toBeHidden()
    expect(api.requestsTo('PUT', '/api/v1/me/push-subscriptions')).toHaveLength(0)
  })
})
