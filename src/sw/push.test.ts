import { describe, expect, it } from 'vitest'
import {
  isServiceWorkerMessage,
  NOTIFICATION_BADGE,
  NOTIFICATION_ICON,
  notificationDataOf,
  notificationFor,
  parsePushPayload,
  pickWindow,
  safeAppPath,
  swErrorMessage,
} from './push'

const origin = 'https://erp.example.test'
const payload = {
  v: 1,
  id: 'n-1',
  title: 'Persetujuan baru',
  body: 'Andi Pratama mengajukan cuti untuk 10–12 Des 2026.',
  url: '/df18/approvals/a-1',
  tag: 'approval:a-1',
}

describe('parsePushPayload', () => {
  it('reads a version 1 payload', () => {
    expect(parsePushPayload(payload)).toEqual(payload)
  })

  it('treats an empty tag as no tag and a missing body as empty', () => {
    expect(parsePushPayload({ ...payload, tag: '', body: undefined })).toMatchObject({
      tag: null,
      body: '',
    })
  })

  it.each([
    ['null', null],
    ['a string', 'hello'],
    ['another version', { ...payload, v: 2 }],
    ['no ID', { ...payload, id: undefined }],
    ['no title', { ...payload, title: 3 }],
    ['no link', { ...payload, url: null }],
  ])('rejects %s', (_name, data) => {
    expect(parsePushPayload(data)).toBeNull()
  })
})

describe('safeAppPath', () => {
  it('keeps app paths with their query and hash', () => {
    expect(safeAppPath('/df/approvals/a-1?tab=history#top', origin)).toBe(
      '/df/approvals/a-1?tab=history#top',
    )
    expect(safeAppPath(`${origin}/account/notifications`, origin)).toBe('/account/notifications')
  })

  it.each(['https://evil.example.test/df', '//evil.example.test/df', 'javascript:alert(1)'])(
    'sends %s home',
    (url) => {
      expect(safeAppPath(url, origin)).toBe('/')
    },
  )
})

describe('notificationFor', () => {
  it('shows the title, text, app icon and tag, and keeps the link and ID for the click', () => {
    const parsed = parsePushPayload(payload)
    expect(notificationFor(parsed, origin)).toEqual({
      title: 'Persetujuan baru',
      options: {
        body: payload.body,
        icon: NOTIFICATION_ICON,
        badge: NOTIFICATION_BADGE,
        tag: 'approval:a-1',
        data: { url: '/df18/approvals/a-1', id: 'n-1' },
      },
    })
  })

  it('leaves the tag out when there is none, so the notification does not replace another', () => {
    const shown = notificationFor(parsePushPayload({ ...payload, tag: null }), origin)
    expect(shown.options).not.toHaveProperty('tag')
  })

  it('never puts a link to another origin on a notification', () => {
    const shown = notificationFor(
      parsePushPayload({ ...payload, url: 'https://evil.example.test' }),
      origin,
    )
    expect(shown.options.data.url).toBe('/')
  })

  it('still shows a notification for a payload it cannot read (Safari requires one)', () => {
    expect(notificationFor(null, origin)).toMatchObject({
      title: 'BILO',
      options: { body: '', data: { url: '/', id: null } },
    })
  })
})

describe('notificationDataOf', () => {
  it('reads the stored link and ID', () => {
    expect(notificationDataOf({ url: '/df/requests', id: 'n-2' }, origin)).toEqual({
      url: '/df/requests',
      id: 'n-2',
    })
  })

  it('falls back to home for anything else', () => {
    expect(notificationDataOf(undefined, origin)).toEqual({ url: '/', id: null })
    expect(notificationDataOf({ url: 'https://evil.example.test' }, origin)).toEqual({
      url: '/',
      id: null,
    })
  })
})

describe('pickWindow', () => {
  const window = (url: string, focused = false, visibilityState = 'hidden') => ({
    url,
    focused,
    visibilityState,
  })

  it('prefers the focused window, then a visible one, then any window of the app', () => {
    const hidden = window(`${origin}/df`)
    const visible = window(`${origin}/df18`, false, 'visible')
    const focused = window(`${origin}/account`, true, 'visible')
    expect(pickWindow([hidden, visible, focused], origin)).toBe(focused)
    expect(pickWindow([hidden, visible], origin)).toBe(visible)
    expect(pickWindow([hidden], origin)).toBe(hidden)
  })

  it('ignores windows of other origins, so the worker opens a new one', () => {
    expect(pickWindow([window('https://other.example.test/', true)], origin)).toBeUndefined()
    expect(pickWindow([], origin)).toBeUndefined()
  })
})

describe('isServiceWorkerMessage', () => {
  it('accepts the two messages the worker sends', () => {
    expect(isServiceWorkerMessage({ type: 'erp:push-received' })).toBe(true)
    expect(isServiceWorkerMessage({ type: 'erp:navigate', url: '/df' })).toBe(true)
  })

  it('ignores anything else', () => {
    expect(isServiceWorkerMessage({ type: 'erp:navigate' })).toBe(false)
    expect(isServiceWorkerMessage({ type: 'SKIP_WAITING' })).toBe(false)
    expect(isServiceWorkerMessage('erp:push-received')).toBe(false)
  })
})

describe('swErrorMessage (OPS-04)', () => {
  it('carries the error to the open windows as a valid message', () => {
    const error = new TypeError('showNotification failed')
    const message = swErrorMessage(error)
    expect(message).toMatchObject({
      type: 'erp:sw-error',
      message: 'TypeError: showNotification failed',
    })
    expect(isServiceWorkerMessage(message)).toBe(true)
    expect(swErrorMessage('plain')).toEqual({ type: 'erp:sw-error', message: 'plain' })
    expect(isServiceWorkerMessage({ type: 'erp:sw-error', message: 1 })).toBe(false)
  })
})
