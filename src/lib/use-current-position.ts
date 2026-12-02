import { useCallback, useEffect, useRef, useState } from 'react'

export type PositionErrorReason = 'unsupported' | 'denied' | 'unavailable' | 'timeout'

export type CurrentPositionState =
  | { status: 'idle' }
  | { status: 'locating' }
  | {
      status: 'success'
      latitude: number
      longitude: number
      /** Radius of 68% confidence, in metres, as the browser reports it. */
      accuracyM: number
    }
  | { status: 'error'; reason: PositionErrorReason }

function reasonOf(error: GeolocationPositionError): PositionErrorReason {
  if (error.code === error.PERMISSION_DENIED) return 'denied'
  if (error.code === error.TIMEOUT) return 'timeout'
  return 'unavailable'
}

/**
 * One-shot browser geolocation ("Use my current location"), with high accuracy and no cached
 * fix. `locate()` asks again; the state tells the UI what to say, including the accuracy.
 */
export function useCurrentPosition(timeoutMs = 15_000) {
  const [state, setState] = useState<CurrentPositionState>({ status: 'idle' })
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setState({ status: 'error', reason: 'unsupported' })
      return
    }
    setState({ status: 'locating' })
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!mounted.current) return
        setState({
          status: 'success',
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyM: position.coords.accuracy,
        })
      },
      (error) => {
        if (mounted.current) setState({ status: 'error', reason: reasonOf(error) })
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs },
    )
  }, [timeoutMs])

  const reset = useCallback(() => setState({ status: 'idle' }), [])

  return { state, locate, reset }
}
