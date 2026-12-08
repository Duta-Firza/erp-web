import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getDeleteMyPushSubscriptionUrl,
  getGetPushConfigUrl,
  getMarkNotificationReadUrl,
  getRegisterMyPushSubscriptionUrl,
} from '@/api/generated/endpoints/notifications/notifications'
import type {
  MarkAllNotificationsRead,
  Notification,
  NotificationList,
  NotificationPreferenceList,
  NotificationUnreadCount,
  PushConfig,
  PushSubscriptionList,
  UpdateNotificationPreferences,
} from '@/api/generated/model'
import { countLabel } from '@/components/count-badge'
import { workerPaths } from '@/sw/push'
import { meFixtures } from '@/test/fixtures'
import {
  notificationFixtures,
  notificationPreferenceFixtures,
  pushSubscriptionFixtures,
} from '@/test/fixtures/notifications'
import { setViewportWidth } from '@/test/media'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

function serveNotifications(initial: Notification[] = notificationFixtures()) {
  let items = initial
  const reads: string[] = []
  const readAll: MarkAllNotificationsRead[] = []
  server.use(
    http.get('/api/v1/notifications', ({ request }) => {
      const unread = new URL(request.url).searchParams.get('unread') === 'true'
      return HttpResponse.json<NotificationList>({
        data: unread ? items.filter((item) => item.readAt === null) : items,
        nextCursor: null,
      })
    }),
    http.get('/api/v1/notifications/unread-count', () =>
      HttpResponse.json<NotificationUnreadCount>({
        count: items.filter((item) => item.readAt === null).length,
      }),
    ),
    http.post('/api/v1/notifications/:id/read', ({ params }) => {
      reads.push(String(params.id))
      items = items.map((item) =>
        item.id === params.id ? { ...item, readAt: new Date().toISOString() } : item,
      )
      return new HttpResponse(null, { status: 204 })
    }),
    http.post('/api/v1/notifications/read-all', async ({ request }) => {
      const body = (await request.json()) as MarkAllNotificationsRead
      readAll.push(body)
      items = items.map((item) =>
        item.createdAt <= body.upTo ? { ...item, readAt: item.readAt ?? body.upTo } : item,
      )
      return HttpResponse.json({ updated: 2 })
    }),
  )
  return { reads, readAll, initial }
}

describe('the bell', () => {
  it('shows the unread count in its name, and "9+" above nine', async () => {
    serveNotifications()
    renderRoute('/df18')
    expect(await screen.findByRole('link', { name: 'Notifikasi, 2 belum dibaca' })).toHaveAttribute(
      'href',
      '/notifications',
    )
    expect(countLabel(9)).toBe('9')
    expect(countLabel(10)).toBe('9+')
  })

  it('opens a panel from 768 px with the latest notifications and "Lihat semua"', async () => {
    setViewportWidth(1280)
    serveNotifications()
    const user = userEvent.setup()
    renderRoute('/df18')
    await user.click(await screen.findByRole('button', { name: 'Notifikasi, 2 belum dibaca' }))
    const panel = await screen.findByRole('dialog')
    expect(await within(panel).findByText('Persetujuan baru')).toBeVisible()
    expect(within(panel).getByRole('link', { name: 'Lihat semua' })).toHaveAttribute(
      'href',
      '/notifications',
    )
  })
})

describe('the notification list', () => {
  it('opens a notification about another company there, and marks it read', async () => {
    const { reads } = serveNotifications()
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    const { router } = renderRoute('/notifications')

    const list = await screen.findByRole('list', { name: 'Daftar notifikasi' })
    const first = within(list).getAllByRole('listitem')[0] as HTMLElement
    // Siti works in two companies: each notification names its company.
    expect(first).toHaveTextContent('DF18')
    expect(first).toHaveTextContent('Belum dibaca')
    await user.click(within(first).getByRole('link'))

    await waitFor(() => expect(router.state.location.pathname).toBe('/df18/attendance'))
    expect(reads).toEqual(['01938000-0000-7000-8000-00000000f001'])
  })

  it('filters the unread ones and marks all read up to the newest shown', async () => {
    const { readAll, initial } = serveNotifications()
    const user = userEvent.setup()
    renderRoute('/notifications')

    await screen.findByText('Jangan lupa absen pulang')
    await user.click(screen.getByRole('radio', { name: 'Belum dibaca' }))
    await waitFor(() => expect(screen.queryByText('Jangan lupa absen pulang')).toBeNull())

    await user.click(screen.getByRole('button', { name: 'Tandai semua dibaca' }))
    expect(await screen.findByText('Sip, semua notifikasi sudah ditandai dibaca.')).toBeVisible()
    expect(readAll).toEqual([{ upTo: initial[0]?.createdAt }])
    expect(
      await screen.findByText('Semua beres! Tidak ada notifikasi yang belum dibaca.'),
    ).toBeVisible()
  })

  it('shows an empty state', async () => {
    serveNotifications([])
    renderRoute('/notifications')
    expect(await screen.findByText('Belum ada notifikasi.')).toBeVisible()
  })
})

describe('notification settings', () => {
  afterEach(() => {
    Reflect.deleteProperty(window, 'PushManager')
    Reflect.deleteProperty(window, 'Notification')
  })

  function servePreferences() {
    const updates: UpdateNotificationPreferences[] = []
    let items = notificationPreferenceFixtures()
    server.use(
      http.get('/api/v1/me/notification-preferences', () =>
        HttpResponse.json<NotificationPreferenceList>(items),
      ),
      http.put('/api/v1/me/notification-preferences', async ({ request }) => {
        const body = (await request.json()) as UpdateNotificationPreferences
        updates.push(body)
        items = items.map((item) => {
          const change = body.items.find((candidate) => candidate.type === item.type)
          return change
            ? {
                ...item,
                email: { ...item.email, value: change.email ?? item.email.value },
                push: { ...item.push, value: change.push ?? item.push.value },
              }
            : item
        })
        return new HttpResponse(null, { status: 204 })
      }),
    )
    return updates
  }

  it('lists the types by category and saves a switch at once', async () => {
    const updates = servePreferences()
    const user = userEvent.setup()
    renderRoute('/account/notifications')

    expect(await screen.findByRole('heading', { name: 'Persetujuan' })).toBeVisible()
    expect(screen.getAllByText('Selalu tampil di BILO').length).toBeGreaterThan(0)
    const email = screen.getByRole('switch', {
      name: 'Email untuk Pengajuan baru menunggu persetujuanmu',
    })
    expect(email).toBeChecked()
    await user.click(email)
    expect(await screen.findByText('Pengaturan notifikasi sudah disimpan.')).toBeVisible()
    expect(updates).toEqual([{ items: [{ type: 'approval.requested', email: false }] }])
    expect(email).not.toBeChecked()
  })

  it('keeps the security email on and locked (OPS-05)', async () => {
    servePreferences()
    renderRoute('/account/notifications')

    const email = await screen.findByRole('switch', { name: 'Email untuk Keamanan akun' })
    expect(email).toBeChecked()
    expect(email).toBeDisabled()
    expect(email).toHaveAccessibleDescription('Selalu dikirim demi keamanan akunmu')
  })

  it('says when this browser cannot receive push', async () => {
    servePreferences()
    renderRoute('/account/notifications')
    expect(await screen.findByText(/Peramban ini tidak mendukung notifikasi push/)).toBeVisible()
  })

  it('turns push on for this device after the permission is given', async () => {
    servePreferences()
    let subscriptions: PushSubscriptionList = pushSubscriptionFixtures()
    const registered: unknown[] = []
    server.use(
      http.get('/api/v1/push/config', () =>
        HttpResponse.json<PushConfig>({ enabled: true, vapidPublicKey: 'AQID' }),
      ),
      http.get('/api/v1/me/push-subscriptions', () =>
        HttpResponse.json<PushSubscriptionList>(subscriptions),
      ),
      http.put('/api/v1/me/push-subscriptions', async ({ request }) => {
        registered.push(await request.json())
        subscriptions = [
          {
            id: '01938000-0000-7000-8000-00000000e001',
            current: true,
            device: { label: 'Chrome · macOS', kind: 'desktop' },
            createdAt: new Date().toISOString(),
            lastSuccessAt: null,
          },
          ...subscriptions,
        ]
        return HttpResponse.json({ id: '01938000-0000-7000-8000-00000000e001' })
      }),
    )
    // A browser with Web Push: the permission is asked, then the device subscribes.
    let browserSubscription: PushSubscription | null = null
    const subscription = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      options: { applicationServerKey: new Uint8Array([1, 2, 3]).buffer },
      toJSON: () => ({
        endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
        keys: { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) },
      }),
      unsubscribe: vi.fn(async () => true),
    } as unknown as PushSubscription
    const pushManager = {
      getSubscription: vi.fn(async () => browserSubscription),
      subscribe: vi.fn(async () => {
        browserSubscription = subscription
        return subscription
      }),
    }
    const registration = { pushManager } as unknown as ServiceWorkerRegistration
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: async () => registration,
        ready: Promise.resolve(registration),
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      },
    })
    const requestPermission = vi.fn(async () => 'granted')
    Object.assign(window, {
      PushManager: class {},
      Notification: { permission: 'default', requestPermission },
    })

    const user = userEvent.setup()
    renderRoute('/account/notifications')
    await user.click(await screen.findByRole('button', { name: 'Aktifkan' }))

    expect(await screen.findByText('Sip, notifikasi push aktif di perangkat ini.')).toBeVisible()
    expect(requestPermission).toHaveBeenCalledTimes(1)
    expect(registered).toEqual([
      {
        endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
        keys: { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) },
      },
    ])
    expect(await screen.findByText('Aktif di perangkat ini.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Kirim notifikasi uji' })).toBeVisible()
    const devices = screen.getByRole('heading', { name: 'Perangkat dengan notifikasi push' })
    expect(devices).toBeVisible()
    expect(screen.getByText('Chrome · Android')).toBeVisible()
    Reflect.deleteProperty(navigator, 'serviceWorker')
  })
})

describe('the service worker paths', () => {
  it('match the generated client', () => {
    expect(workerPaths.pushConfig).toBe(getGetPushConfigUrl())
    expect(workerPaths.pushSubscriptions).toBe(getRegisterMyPushSubscriptionUrl())
    expect(workerPaths.markRead('n-1')).toBe(getMarkNotificationReadUrl('n-1'))
    expect(getDeleteMyPushSubscriptionUrl('x')).toContain(workerPaths.pushSubscriptions)
  })
})
