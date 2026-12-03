import type { AttendanceEvent, AttendanceToday, ClockState } from '@/api/generated/model'
import type { ClockQueueStore, QueuedClockEvent } from './queue-store'

/*
 * Sending the offline clock queue (ATT-06) and showing it: events go strictly in capture order,
 * one at a time, because the server checks the in/out order around each one. Network and server
 * errors keep an event queued with a backoff; refusals move it to "Tidak terkirim".
 */

/** The first retry waits at least 30 seconds, doubling up to 10 minutes. */
export function retryDelayMs(attempts: number): number {
  return Math.min(30_000 * 2 ** Math.max(0, attempts - 1), 10 * 60_000)
}

/** When the event happened by the server's clock: the device time plus the stored offset. */
export function correctedTime(
  entry: Pick<QueuedClockEvent, 'deviceTime' | 'clockOffsetMs'>,
): number {
  return Date.parse(entry.deviceTime) + entry.clockOffsetMs
}

/** What became of one send. */
export type SendOutcome =
  | { outcome: 'sent' }
  | { outcome: 'rejected'; code: string }
  | { outcome: 'retry'; code: string }
  | { outcome: 'unauthenticated' }

export interface SyncOptions {
  store: ClockQueueStore
  userId: string
  companyId: string
  now: number
  /** The policy's `offlineMaxAgeHours` when known: older events are dropped before sending. */
  maxAgeHours: number | undefined
  send: (entry: QueuedClockEvent) => Promise<SendOutcome>
  /** "Mengirim 1 dari 2…". */
  onProgress?: (done: number, total: number) => void
}

export interface SyncResult {
  sent: number
  /** Refused now (by the server, or too old). */
  rejected: QueuedClockEvent[]
  /** Something stopped the run (a network or server error, or no session): the rest waits. */
  stopped: boolean
}

/** Sends the queue of one user in one company, oldest first, one at a time. */
export async function syncQueue({
  store,
  userId,
  companyId,
  now,
  maxAgeHours,
  send,
  onProgress,
}: SyncOptions): Promise<SyncResult> {
  const queued = (await store.list(userId, companyId)).filter((entry) => entry.status === 'queued')
  const result: SyncResult = { sent: 0, rejected: [], stopped: false }
  for (const [index, entry] of queued.entries()) {
    if (maxAgeHours !== undefined && now - correctedTime(entry) > maxAgeHours * 3_600_000) {
      const dropped: QueuedClockEvent = {
        ...entry,
        status: 'rejected',
        lastError: 'OFFLINE_EVENT_TOO_OLD',
      }
      await store.put(dropped)
      result.rejected.push(dropped)
      continue
    }
    // Strict order: an event waiting for its retry holds back the ones after it.
    if (entry.nextAttemptAt > now) {
      result.stopped = true
      break
    }
    onProgress?.(index + 1, queued.length)
    const outcome = await send(entry)
    if (outcome.outcome === 'sent') {
      await store.remove(entry.key)
      result.sent++
    } else if (outcome.outcome === 'rejected') {
      const rejected: QueuedClockEvent = { ...entry, status: 'rejected', lastError: outcome.code }
      await store.put(rejected)
      result.rejected.push(rejected)
    } else if (outcome.outcome === 'retry') {
      const attempts = entry.attempts + 1
      await store.put({
        ...entry,
        attempts,
        lastError: outcome.code,
        nextAttemptAt: now + retryDelayMs(attempts),
      })
      result.stopped = true
      break
    } else {
      // 401: kept for the next sign-in of the same user.
      result.stopped = true
      break
    }
  }
  return result
}

/** A queued event shown as a clock event of the day, with the `offline` flag. */
export function pendingEvent(entry: QueuedClockEvent, today: AttendanceToday): AttendanceEvent {
  const occurredAt = new Date(correctedTime(entry)).toISOString()
  return {
    id: entry.key,
    kind: entry.kind,
    occurredAt,
    deviceTime: entry.deviceTime,
    localDate: today.localDate,
    timezone: today.timezone,
    location: entry.location
      ? {
          latitude: entry.location.latitude,
          longitude: entry.location.longitude,
          accuracyM: Math.round(entry.location.accuracyM),
        }
      : null,
    nearestLocation: null,
    distanceM: null,
    withinLocation: null,
    flags: entry.location ? ['offline'] : ['offline', 'no_location'],
    source: 'offline',
    note: entry.note,
    device: null,
    address: null,
    anonymizedAt: null,
    createdAt: occurredAt,
    voided: false,
    voidedByCorrectionId: null,
    correctionId: null,
    correctionApprovedBy: null,
  }
}

export interface CombinedToday {
  state: ClockState
  /** The open clock-in (server or queued). */
  openEvent: AttendanceEvent | null
  /** The server's events, then the queued ones. */
  events: AttendanceEvent[]
  /** Keys of the events still waiting to be sent. */
  pendingKeys: ReadonlySet<string>
}

/**
 * The Today state with the queue (ATT-06): after an offline clock-in the next tap is "Absen
 * Pulang", and queued events are listed with the day's events.
 */
export function combineToday(
  today: AttendanceToday,
  queued: readonly QueuedClockEvent[],
): CombinedToday {
  const pending = queued.filter((entry) => entry.status === 'queued')
  const pendingEvents = pending.map((entry) => pendingEvent(entry, today))
  const last = pendingEvents[pendingEvents.length - 1]
  if (!last) {
    return {
      state: today.state,
      openEvent: today.openEvent,
      events: today.events,
      pendingKeys: new Set(),
    }
  }
  return {
    state: last.kind === 'in' ? 'clocked_in' : 'clocked_out',
    openEvent: last.kind === 'in' ? last : null,
    events: [...today.events, ...pendingEvents],
    pendingKeys: new Set(pending.map((entry) => entry.key)),
  }
}
