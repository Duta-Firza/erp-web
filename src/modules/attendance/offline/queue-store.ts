import type { ClockEventKind, CreateAttendanceEventRequestLocation } from '@/api/generated/model'

/*
 * The offline clock queue (ATT-06): clock events captured without a network wait on the device
 * until the page sends them. They live in IndexedDB (`erp-offline`, store `clock-events`), keyed
 * by the idempotency key, behind a small wrapper so there is no dependency. Rejected events stay
 * there too, marked, until the employee dismisses them.
 */

export interface QueuedClockEvent {
  /** The Idempotency-Key the event is sent with. */
  key: string
  userId: string
  companyId: string
  kind: ClockEventKind
  /** The device clock when the event was captured. */
  deviceTime: string
  /** The last known server time minus device time, sent so the server corrects the time. */
  clockOffsetMs: number
  location: CreateAttendanceEventRequestLocation | null
  note: string | null
  /** `queued`: waiting to be sent. `rejected`: the server (or the age limit) refused it. */
  status: 'queued' | 'rejected'
  attempts: number
  /** The last error code (network, server or rejection). */
  lastError: string | null
  /** Not sent again before this time (ms since epoch), after a network or server error. */
  nextAttemptAt: number
}

/** Where queued events are kept. IndexedDB in the browser, memory in tests. */
export interface ClockQueueStore {
  /** The entries of one user in one company, oldest capture first. */
  list(userId: string, companyId: string): Promise<QueuedClockEvent[]>
  /** Every entry of one user, in any company (for the sign-out warning). */
  listForUser(userId: string): Promise<QueuedClockEvent[]>
  put(entry: QueuedClockEvent): Promise<void>
  remove(key: string): Promise<void>
}

function byCapture(a: QueuedClockEvent, b: QueuedClockEvent): number {
  return a.deviceTime.localeCompare(b.deviceTime)
}

/** A store in memory: tests, and browsers without IndexedDB (the queue then lasts a page load). */
export function createMemoryQueueStore(): ClockQueueStore {
  const entries = new Map<string, QueuedClockEvent>()
  return {
    list: async (userId, companyId) =>
      [...entries.values()]
        .filter((entry) => entry.userId === userId && entry.companyId === companyId)
        .sort(byCapture),
    listForUser: async (userId) =>
      [...entries.values()].filter((entry) => entry.userId === userId).sort(byCapture),
    put: async (entry) => {
      entries.set(entry.key, structuredClone(entry))
    },
    remove: async (key) => {
      entries.delete(key)
    },
  }
}

const DB_NAME = 'erp-offline'
const STORE = 'clock-events'

function promised<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: 'key' })
      store.createIndex('user', 'userId')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

/** The IndexedDB store: `erp-offline` / `clock-events`, keyed by the idempotency key. */
export function createIndexedDbQueueStore(): ClockQueueStore {
  let database: Promise<IDBDatabase> | undefined
  const run = async <T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>,
  ) => {
    database ??= openDatabase()
    const db = await database
    return promised(action(db.transaction(STORE, mode).objectStore(STORE)))
  }
  const listForUser = async (userId: string) =>
    (
      (await run('readonly', (store) => store.index('user').getAll(userId))) as QueuedClockEvent[]
    ).sort(byCapture)
  return {
    listForUser,
    list: async (userId, companyId) =>
      (await listForUser(userId)).filter((entry) => entry.companyId === companyId),
    put: async (entry) => {
      await run('readwrite', (store) => store.put(entry))
    },
    remove: async (key) => {
      await run('readwrite', (store) => store.delete(key))
    },
  }
}

let current: ClockQueueStore | undefined

/** The store the app uses: IndexedDB where the browser has it, memory otherwise. */
export function clockQueueStore(): ClockQueueStore {
  current ??=
    typeof indexedDB === 'undefined' ? createMemoryQueueStore() : createIndexedDbQueueStore()
  return current
}

/** Replaces the store (tests). */
export function setClockQueueStore(store: ClockQueueStore | undefined): void {
  current = store
}
