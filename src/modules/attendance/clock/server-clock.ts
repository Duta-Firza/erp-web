import { useEffect, useState } from 'react'

/*
 * Server time is authoritative for clock events (ATT-04). The Today card shows the server's time,
 * not the device's: the offset between the two is taken from the `serverTime` field of
 * `/me/attendance/today` and applied to the device clock as it ticks.
 */

/**
 * How far the server clock is ahead of the device clock, in milliseconds: the `serverTime` of a
 * response minus the device time when the response arrived. 0 when the time is not valid.
 */
export function serverOffsetMs(serverTime: string | undefined, receivedAt: number): number {
  if (!serverTime || receivedAt <= 0) return 0
  const server = Date.parse(serverTime)
  return Number.isNaN(server) ? 0 : server - receivedAt
}

/** The server's current time, ticking every `intervalMs` (default: each second). */
export function useServerNow(offsetMs: number, intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date(Date.now() + offsetMs))
  useEffect(() => {
    setNow(new Date(Date.now() + offsetMs))
    const timer = window.setInterval(() => setNow(new Date(Date.now() + offsetMs)), intervalMs)
    return () => window.clearInterval(timer)
  }, [offsetMs, intervalMs])
  return now
}
