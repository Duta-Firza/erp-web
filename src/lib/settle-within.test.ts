import { afterEach, describe, expect, it, vi } from 'vitest'
import { settleWithin } from './settle-within'

afterEach(() => {
  vi.useRealTimers()
})

describe('settleWithin', () => {
  it('resolves when the promise does', async () => {
    await expect(settleWithin(Promise.resolve('data'), 1000)).resolves.toBeUndefined()
  })

  it('resolves, never rejects, when the promise fails', async () => {
    await expect(settleWithin(Promise.reject(new Error('offline')), 1000)).resolves.toBeUndefined()
  })

  it('stops waiting after the limit', async () => {
    vi.useFakeTimers()
    let settled = false
    void settleWithin(new Promise(() => {}), 1000).then(() => {
      settled = true
    })
    await vi.advanceTimersByTimeAsync(999)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(settled).toBe(true)
  })
})
