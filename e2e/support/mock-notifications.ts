import type {
  MarkAllNotificationsRead,
  MarkAllNotificationsReadResult,
  Notification,
  NotificationList,
  NotificationPreference,
  NotificationPreferenceList,
  NotificationUnreadCount,
  PushConfig,
  PushSubscriptionId,
  PushSubscriptionInput,
  PushSubscriptionList,
  PushSubscription as PushSubscriptionRow,
  UpdateNotificationPreferences,
} from '../../src/api/generated/model'
import { notificationPreferenceFixtures } from '../../src/test/fixtures/notifications'
import { type MockApi, problemResponse } from './api'

/** A VAPID public key for the mock server (65 bytes, base64url). */
export const MOCK_VAPID_KEY =
  'BNbxGYNMhEIi9zrneh7mqV4oUanjLUK3m-mYZBc62frMKrEoMk88r3Lk596T0ck9xlT-aOm7KFZjjN3RJpKQHAE'

/** The notification state of one person (PLT-04): their list, settings and push devices. */
export interface MockNotificationState {
  notifications: Notification[]
  preferences: NotificationPreference[]
  pushSubscriptions: (PushSubscriptionRow & { endpoint?: string })[]
}

/**
 * Notifications (PLT-04): the list, the unread count, marking read, the settings and push
 * subscriptions, per signed-in user and in the self context (no `X-Company-Id`). Notifications
 * about a company the user can no longer open are left out, as the API does.
 */
export function registerNotifications(api: MockApi): void {
  const stateOf = (userId: string): MockNotificationState => {
    let state = api.notificationStates.get(userId)
    if (!state) {
      state = {
        notifications: [],
        preferences: notificationPreferenceFixtures(),
        pushSubscriptions: [],
      }
      api.notificationStates.set(userId, state)
    }
    return state
  }
  const visible = (userId: string) => {
    const companies = new Set(api.me?.companies.map((company) => company.id))
    return stateOf(userId).notifications.filter(
      (notification) => !notification.company || companies.has(notification.company.id),
    )
  }
  const withUser = (respond: (userId: string) => ReturnType<Parameters<MockApi['on']>[2]>) =>
    api.me ? respond(api.me.user.id) : problemResponse(401, 'UNAUTHENTICATED')

  api.on('GET', '/api/v1/notifications', ({ url }) =>
    withUser((userId) => {
      const unread = url.searchParams.get('unread') === 'true'
      const limit = Number(url.searchParams.get('limit') ?? 20)
      const data = visible(userId)
        .filter((notification) => !unread || notification.readAt === null)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit)
      return { json: { data, nextCursor: null } satisfies NotificationList }
    }),
  )
  api.on('GET', '/api/v1/notifications/unread-count', () =>
    withUser((userId) => ({
      json: {
        count: visible(userId).filter((notification) => notification.readAt === null).length,
      } satisfies NotificationUnreadCount,
    })),
  )
  api.on('POST', '/api/v1/notifications/:id/read', ({ params }) =>
    withUser((userId) => {
      const notification = stateOf(userId).notifications.find((item) => item.id === params.id)
      if (!notification) return problemResponse(404, 'NOT_FOUND')
      notification.readAt ??= new Date().toISOString()
      return { status: 204 }
    }),
  )
  api.on('POST', '/api/v1/notifications/read-all', ({ body }) =>
    withUser((userId) => {
      const { upTo } = body as MarkAllNotificationsRead
      let updated = 0
      for (const notification of visible(userId)) {
        if (notification.readAt === null && notification.createdAt <= upTo) {
          notification.readAt = new Date().toISOString()
          updated += 1
        }
      }
      return { json: { updated } satisfies MarkAllNotificationsReadResult }
    }),
  )
  api.on('GET', '/api/v1/me/notification-preferences', () =>
    withUser((userId) => ({
      json: stateOf(userId).preferences satisfies NotificationPreferenceList,
    })),
  )
  api.on('PUT', '/api/v1/me/notification-preferences', ({ body }) =>
    withUser((userId) => {
      const state = stateOf(userId)
      for (const change of (body as UpdateNotificationPreferences).items) {
        const preference = state.preferences.find((item) => item.type === change.type)
        if (!preference) return problemResponse(422, 'NOTIFICATION_TYPE_UNKNOWN')
        if (change.email !== undefined) preference.email.value = change.email
        if (change.push !== undefined) preference.push.value = change.push
      }
      return { status: 204 }
    }),
  )
  api.on('GET', '/api/v1/push/config', () =>
    withUser(() => ({
      json: {
        enabled: api.pushEnabled,
        vapidPublicKey: api.pushEnabled ? MOCK_VAPID_KEY : null,
      } satisfies PushConfig,
    })),
  )
  api.on('GET', '/api/v1/me/push-subscriptions', () =>
    withUser((userId) => ({
      json: stateOf(userId).pushSubscriptions.map(
        ({ endpoint: _endpoint, ...subscription }) => subscription,
      ) satisfies PushSubscriptionList,
    })),
  )
  api.on('PUT', '/api/v1/me/push-subscriptions', ({ body }) =>
    withUser((userId) => {
      if (!api.pushEnabled) return problemResponse(409, 'PUSH_DISABLED')
      const { endpoint } = body as PushSubscriptionInput
      const state = stateOf(userId)
      const existing = state.pushSubscriptions.find((item) => item.endpoint === endpoint)
      const id = existing?.id ?? `01938000-0000-7000-8000-${String(Date.now()).slice(-12)}`
      state.pushSubscriptions = [
        {
          id,
          endpoint,
          current: true,
          device: { label: 'Chrome · Linux', kind: 'desktop' },
          createdAt: new Date().toISOString(),
          lastSuccessAt: null,
        },
        ...state.pushSubscriptions.filter((item) => item.id !== id),
      ]
      return { json: { id } satisfies PushSubscriptionId }
    }),
  )
  api.on('DELETE', '/api/v1/me/push-subscriptions/:id', ({ params }) =>
    withUser((userId) => {
      const state = stateOf(userId)
      if (!state.pushSubscriptions.some((item) => item.id === params.id)) {
        return problemResponse(404, 'NOT_FOUND')
      }
      state.pushSubscriptions = state.pushSubscriptions.filter((item) => item.id !== params.id)
      return { status: 204 }
    }),
  )
  api.on('POST', '/api/v1/me/push-subscriptions/:id/test', ({ params }) =>
    withUser((userId) =>
      stateOf(userId).pushSubscriptions.some((item) => item.id === params.id)
        ? { status: 202 }
        : problemResponse(404, 'NOT_FOUND'),
    ),
  )
}
