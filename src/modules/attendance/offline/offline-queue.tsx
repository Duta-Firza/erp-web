import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  createAttendanceEvent,
  getGetMyAttendanceTodayQueryKey,
} from '@/api/generated/endpoints/attendance/attendance'
import type { AttendanceToday } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { readStorage, storageKeys, writeStorage } from '@/lib/storage'
import { type SendOutcome, syncQueue } from './queue'
import { clockQueueStore, type QueuedClockEvent } from './queue-store'

/*
 * The offline queue as the app sees it (ATT-06): the queued and rejected events of the signed-in
 * user in the active company, kept in a small external store so the Today card and the sync
 * driver share them. The page sends the queue itself (ADR 0004, amended 2026-12-03).
 */

interface Snapshot {
  owner: string | undefined
  entries: readonly QueuedClockEvent[]
  /** While sending: "Mengirim 1 dari 2…". */
  progress: { done: number; total: number } | null
}

let snapshot: Snapshot = { owner: undefined, entries: [], progress: null }
const listeners = new Set<() => void>()
let syncing = false

function emit(next: Partial<Snapshot>): void {
  snapshot = { ...snapshot, ...next }
  for (const listener of listeners) listener()
}

function ownerOf(userId: string, companyId: string): string {
  return `${userId}:${companyId}`
}

/** Reads the queue of a user in a company from the store into the snapshot. */
export async function loadQueue(userId: string, companyId: string): Promise<void> {
  const entries = await clockQueueStore().list(userId, companyId)
  emit({ owner: ownerOf(userId, companyId), entries })
}

/** Adds a clock event captured offline. */
export async function enqueueClockEvent(entry: QueuedClockEvent): Promise<void> {
  await clockQueueStore().put(entry)
  await loadQueue(entry.userId, entry.companyId)
}

/** Removes rejected events once the employee has read them ("Tutup"). */
export async function dismissRejected(userId: string, companyId: string): Promise<void> {
  const store = clockQueueStore()
  for (const entry of await store.list(userId, companyId)) {
    if (entry.status === 'rejected') await store.remove(entry.key)
  }
  await loadQueue(userId, companyId)
}

/** Clears every entry of a user (sign-out after the warning). */
export async function clearQueueForUser(userId: string): Promise<void> {
  const store = clockQueueStore()
  for (const entry of await store.listForUser(userId)) await store.remove(entry.key)
  emit({ entries: [], progress: null })
}

/** How many events of a user still wait to be sent, in any company. */
export async function queuedCountForUser(userId: string): Promise<number> {
  return (await clockQueueStore().listForUser(userId)).filter((entry) => entry.status === 'queued')
    .length
}

/** The queue of the signed-in user in the active company. */
export function useOfflineQueue(userId: string | undefined, companyId: string | undefined) {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => snapshot,
  )
  const mine = userId && companyId && current.owner === ownerOf(userId, companyId)
  return {
    queued: mine ? current.entries.filter((entry) => entry.status === 'queued') : [],
    rejected: mine ? current.entries.filter((entry) => entry.status === 'rejected') : [],
    entries: mine ? current.entries : [],
    progress: mine ? current.progress : null,
  }
}

/** The last known server time minus device time, from the latest Today response. */
export function storedClockOffset(): number {
  const value = Number(readStorage(storageKeys.clockOffset))
  return Number.isFinite(value) && Math.abs(value) <= 86_400_000 ? Math.round(value) : 0
}

export function storeClockOffset(offsetMs: number): void {
  writeStorage(storageKeys.clockOffset, String(Math.round(offsetMs)))
}

/** Sends one queued event as `source: "offline"` and says what became of it. */
async function sendQueued(entry: QueuedClockEvent): Promise<SendOutcome> {
  try {
    await createAttendanceEvent(
      {
        kind: entry.kind,
        location: entry.location,
        deviceTime: entry.deviceTime,
        clockOffsetMs: entry.clockOffsetMs,
        source: 'offline',
        ...(entry.note && { note: entry.note }),
      },
      { headers: { 'Idempotency-Key': entry.key } },
    )
    return { outcome: 'sent' }
  } catch (error) {
    if (!isApiProblem(error)) return { outcome: 'retry', code: 'NETWORK_ERROR' }
    // 401, or 2FA to set up first (OPS-05): kept, and sent once the session may clock in again.
    if (error.status === 401 || error.code === 'MFA_SETUP_REQUIRED') {
      return { outcome: 'unauthenticated' }
    }
    if (error.status === 0 || error.status === 429 || error.status >= 500) {
      return { outcome: 'retry', code: error.code }
    }
    return { outcome: 'rejected', code: error.code }
  }
}

/**
 * Sends the queue of a user in the active company, if nothing else is sending. Returns how many
 * were sent (0 when another run was going on).
 */
export async function runQueueSync(
  userId: string,
  companyId: string,
  maxAgeHours: number | undefined,
): Promise<number> {
  if (syncing) return 0
  syncing = true
  try {
    const result = await syncQueue({
      store: clockQueueStore(),
      userId,
      companyId,
      now: Date.now(),
      maxAgeHours,
      send: sendQueued,
      onProgress: (done, total) => emit({ progress: { done, total } }),
    })
    return result.sent
  } finally {
    syncing = false
    emit({ progress: null })
    await loadQueue(userId, companyId)
  }
}

/**
 * Sends the offline queue while a company page is open (ATT-06): at start, when the device comes
 * online, when the page becomes visible, and every 60 seconds while events wait. Renders nothing.
 */
export function OfflineQueueSync({ userId, companyId }: { userId: string; companyId: string }) {
  const { t } = useTranslation('attendance')
  const queryClient = useQueryClient()
  const { queued } = useOfflineQueue(userId, companyId)
  const waiting = queued.length > 0

  const sync = useCallback(async () => {
    if (!navigator.onLine) return
    const today = queryClient.getQueryData<AttendanceToday>(getGetMyAttendanceTodayQueryKey())
    const sent = await runQueueSync(userId, companyId, today?.policy.offlineMaxAgeHours)
    if (sent > 0) {
      toast.success(t('offline.sent', { count: sent }))
      await queryClient.invalidateQueries({
        predicate: ({ queryKey }) =>
          typeof queryKey[0] === 'string' && queryKey[0].startsWith('/api/v1/me/attendance'),
      })
    }
  }, [queryClient, userId, companyId, t])

  useEffect(() => {
    void loadQueue(userId, companyId).then(sync)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void sync()
    }
    const onOnline = () => void sync()
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId, companyId, sync])

  useEffect(() => {
    if (!waiting) return
    const timer = window.setInterval(() => void sync(), 60_000)
    return () => window.clearInterval(timer)
  }, [waiting, sync])

  return null
}
