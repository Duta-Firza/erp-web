import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { serverOffsetMs, useServerNow } from './server-clock'

afterEach(() => {
  vi.useRealTimers()
})

describe('serverOffsetMs', () => {
  it('is the server time minus the device time at arrival', () => {
    const receivedAt = Date.parse('2026-12-03T01:00:00Z')
    expect(serverOffsetMs('2026-12-03T01:02:30Z', receivedAt)).toBe(150_000)
    expect(serverOffsetMs('2026-12-03T00:59:00Z', receivedAt)).toBe(-60_000)
  })

  it('is zero without a valid time', () => {
    expect(serverOffsetMs(undefined, Date.now())).toBe(0)
    expect(serverOffsetMs('not a date', Date.now())).toBe(0)
    expect(serverOffsetMs('2026-12-03T01:00:00Z', 0)).toBe(0)
  })
})

describe('useServerNow', () => {
  it('applies the offset and keeps ticking', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-03T01:00:00Z'))
    const { result } = renderHook(() => useServerNow(120_000))
    expect(result.current.toISOString()).toBe('2026-12-03T01:02:00.000Z')

    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(result.current.toISOString()).toBe('2026-12-03T01:02:05.000Z')
  })
})
