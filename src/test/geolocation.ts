import { vi } from 'vitest'

/** What the fake browser answers to the next position requests. */
export type FakePosition =
  | { latitude: number; longitude: number; accuracy: number }
  | { error: 1 | 2 | 3 }

/**
 * Installs a fake `navigator.geolocation` that answers each request asynchronously with the
 * current `answer` (change it between requests). Remove it with `uninstall()`.
 */
export function fakeGeolocation(initial: FakePosition) {
  const state = { answer: initial, requests: [] as (PositionOptions | undefined)[] }
  const getCurrentPosition = vi.fn(
    (
      success: PositionCallback,
      failure?: PositionErrorCallback | null,
      options?: PositionOptions,
    ) => {
      state.requests.push(options)
      const answer = state.answer
      setTimeout(() => {
        if ('error' in answer) {
          failure?.({
            code: answer.error,
            message: 'fake',
            PERMISSION_DENIED: 1,
            POSITION_UNAVAILABLE: 2,
            TIMEOUT: 3,
          } as GeolocationPositionError)
        } else {
          success({
            coords: {
              latitude: answer.latitude,
              longitude: answer.longitude,
              accuracy: answer.accuracy,
            },
            timestamp: Date.now(),
          } as GeolocationPosition)
        }
      }, 0)
    },
  )
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition },
  })
  return {
    state,
    uninstall: () => Reflect.deleteProperty(navigator, 'geolocation'),
  }
}
