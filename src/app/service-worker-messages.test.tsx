import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderRoute } from '@/test/render'
import { onPushReceived } from './service-worker-messages'

/** A stand-in for `navigator.serviceWorker`: the worker's messages arrive as `message` events. */
class FakeContainer extends EventTarget {
  post(data: unknown) {
    this.dispatchEvent(new MessageEvent('message', { data }))
  }
}

describe('ServiceWorkerMessages', () => {
  let container: FakeContainer

  beforeEach(() => {
    container = new FakeContainer()
    Object.defineProperty(navigator, 'serviceWorker', { value: container, configurable: true })
  })

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'serviceWorker')
  })

  it('opens the link of a clicked notification in this window', async () => {
    const { router } = renderRoute('/account')
    await screen.findByRole('heading', { level: 1, name: 'Akun saya' })

    act(() => container.post({ type: 'erp:navigate', url: '/account/password' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ubah kata sandi' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/account/password')
  })

  it('never follows a link to another origin', async () => {
    const { router } = renderRoute('/account')
    await screen.findByRole('heading', { level: 1, name: 'Akun saya' })

    act(() => container.post({ type: 'erp:navigate', url: 'https://evil.example.test/account' }))

    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })

  it('tells the listeners when a push arrives', async () => {
    const listener = vi.fn()
    const unsubscribe = onPushReceived(listener)
    renderRoute('/account')
    await screen.findByRole('heading', { level: 1, name: 'Akun saya' })

    act(() => container.post({ type: 'erp:push-received' }))
    act(() => container.post({ type: 'something-else' }))
    expect(listener).toHaveBeenCalledTimes(1)

    unsubscribe()
    act(() => container.post({ type: 'erp:push-received' }))
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
