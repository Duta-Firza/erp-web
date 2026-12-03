import { useCallback, useEffect, useRef, useState } from 'react'

export type PositionErrorReason = 'unsupported' | 'denied' | 'unavailable' | 'timeout'

/** A fix from the browser, or why there is none. */
export type PositionResult =
  | {
      status: 'success'
      latitude: number
      longitude: number
      /** Radius of 68% confidence, in metres, as the browser reports it. */
      accuracyM: number
    }
  | { status: 'error'; reason: PositionErrorReason }

export type CurrentPositionState = { status: 'idle' } | { status: 'locating' } | PositionResult

/** How long the browser may take for a fix (ATT-04: 15 s). */
export const POSITION_TIMEOUT_MS = 15_000

function reasonOf(error: GeolocationPositionError): PositionErrorReason {
  if (error.code === error.PERMISSION_DENIED) return 'denied'
  if (error.code === error.TIMEOUT) return 'timeout'
  return 'unavailable'
}

/**
 * Asks the browser once for a fresh, high-accuracy position: `enableHighAccuracy`, no cached fix
 * (`maximumAge: 0`) and a timeout. Never rejects; failures resolve with their reason.
 */
export function requestPosition(timeoutMs = POSITION_TIMEOUT_MS): Promise<PositionResult> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return Promise.resolve({ status: 'error', reason: 'unsupported' })
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          status: 'success',
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyM: position.coords.accuracy,
        }),
      (error) => resolve({ status: 'error', reason: reasonOf(error) }),
      { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs },
    )
  })
}

/**
 * One-shot browser geolocation ("Use my current location", clock events), with high accuracy and
 * no cached fix. `locate()` asks again and resolves with the result; the state tells the UI what
 * to say meanwhile, including the accuracy. Only the latest request updates the state.
 */
export function useCurrentPosition(timeoutMs = POSITION_TIMEOUT_MS) {
  const [state, setState] = useState<CurrentPositionState>({ status: 'idle' })
  const mounted = useRef(true)
  const latest = useRef(0)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const locate = useCallback(async (): Promise<PositionResult> => {
    const request = ++latest.current
    setState({ status: 'locating' })
    const result = await requestPosition(timeoutMs)
    if (mounted.current && request === latest.current) setState(result)
    return result
  }, [timeoutMs])

  const reset = useCallback(() => {
    latest.current++
    setState({ status: 'idle' })
  }, [])

  return { state, locate, reset }
}

export type GeolocationPermission = PermissionState | 'unknown'

/**
 * Whether the site may use the location (`granted`, `denied`, `prompt`), following changes made
 * in the browser settings. `unknown` where the Permissions API cannot tell (older Safari).
 */
export function useGeolocationPermission(): GeolocationPermission {
  const [permission, setPermission] = useState<GeolocationPermission>('unknown')
  useEffect(() => {
    let status: PermissionStatus | undefined
    let cancelled = false
    const update = () => {
      if (status && !cancelled) setPermission(status.state)
    }
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((result) => {
        status = result
        update()
        status.addEventListener('change', update)
      })
      .catch(() => {
        // Not supported for geolocation here: stay `unknown`.
      })
    return () => {
      cancelled = true
      status?.removeEventListener('change', update)
    }
  }, [])
  return permission
}
