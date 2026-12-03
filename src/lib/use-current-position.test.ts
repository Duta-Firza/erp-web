import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestPosition, useCurrentPosition } from './use-current-position'

type Success = (position: GeolocationPosition) => void
type Failure = (error: GeolocationPositionError) => void

function positionError(code: number): GeolocationPositionError {
  return {
    code,
    message: 'test',
    PERMISSION_DENIED: 1,
    POSITION_UNAVAILABLE: 2,
    TIMEOUT: 3,
  } as GeolocationPositionError
}

/** Installs a fake `navigator.geolocation` whose next answer the test decides. */
function fakeGeolocation() {
  const calls: { success: Success; failure: Failure; options?: PositionOptions }[] = []
  const getCurrentPosition = vi.fn(
    (success: Success, failure: Failure, options?: PositionOptions) => {
      calls.push({ success, failure, options })
    },
  )
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition },
  })
  const last = () => {
    const call = calls.at(-1)
    if (!call) throw new Error('No geolocation request')
    return call
  }
  return {
    calls,
    succeed(latitude: number, longitude: number, accuracy: number) {
      last().success({
        coords: { latitude, longitude, accuracy },
        timestamp: Date.now(),
      } as GeolocationPosition)
    },
    fail(code: number) {
      last().failure(positionError(code))
    },
  }
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'geolocation')
})

describe('requestPosition', () => {
  it('asks for a fresh high-accuracy fix with a 15 s timeout', async () => {
    const geo = fakeGeolocation()
    const result = requestPosition()
    expect(geo.calls[0]?.options).toEqual({
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 15_000,
    })
    geo.succeed(-6.2, 106.8, 12)
    await expect(result).resolves.toEqual({
      status: 'success',
      latitude: -6.2,
      longitude: 106.8,
      accuracyM: 12,
    })
  })

  it.each([
    [1, 'denied'],
    [2, 'unavailable'],
    [3, 'timeout'],
  ] as const)('maps error code %i to %s', async (code, reason) => {
    const geo = fakeGeolocation()
    const result = requestPosition()
    geo.fail(code)
    await expect(result).resolves.toEqual({ status: 'error', reason })
  })

  it('reports a browser without geolocation', async () => {
    await expect(requestPosition()).resolves.toEqual({ status: 'error', reason: 'unsupported' })
  })
})

describe('useCurrentPosition', () => {
  it('shows locating, then the fix, and resolves locate() with it', async () => {
    const geo = fakeGeolocation()
    const { result } = renderHook(() => useCurrentPosition())
    expect(result.current.state).toEqual({ status: 'idle' })

    let located: Promise<unknown> = Promise.resolve()
    act(() => {
      located = result.current.locate()
    })
    expect(result.current.state).toEqual({ status: 'locating' })

    await act(async () => {
      geo.succeed(-6.2, 106.8, 30)
      await located
    })
    expect(result.current.state).toMatchObject({ status: 'success', accuracyM: 30 })
    await expect(located).resolves.toMatchObject({ status: 'success' })
  })

  it('ignores an answer that arrives after a reset', async () => {
    const geo = fakeGeolocation()
    const { result } = renderHook(() => useCurrentPosition())
    let located: Promise<unknown> = Promise.resolve()
    act(() => {
      located = result.current.locate()
    })
    act(() => result.current.reset())
    await act(async () => {
      geo.fail(1)
      await located
    })
    expect(result.current.state).toEqual({ status: 'idle' })
  })
})
