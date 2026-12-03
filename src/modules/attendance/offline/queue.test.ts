import { describe, expect, it } from 'vitest'
import { todayFixture } from '@/test/fixtures/attendance'
import { combineToday, correctedTime, retryDelayMs, type SendOutcome, syncQueue } from './queue'
import { createMemoryQueueStore, type QueuedClockEvent } from './queue-store'

const NOW = Date.parse('2026-12-03T05:00:00Z')

function entry(
  fields: Partial<QueuedClockEvent> & Pick<QueuedClockEvent, 'key'>,
): QueuedClockEvent {
  return {
    userId: 'u1',
    companyId: 'c1',
    kind: 'in',
    deviceTime: '2026-12-03T01:00:00.000Z',
    clockOffsetMs: 0,
    location: { latitude: -6.2, longitude: 106.8, accuracyM: 12 },
    note: null,
    status: 'queued',
    attempts: 0,
    lastError: null,
    nextAttemptAt: 0,
    ...fields,
  }
}

async function storeWith(...entries: QueuedClockEvent[]) {
  const store = createMemoryQueueStore()
  for (const item of entries) await store.put(item)
  return store
}

describe('syncQueue', () => {
  it('sends in capture order, one at a time, and removes what was accepted', async () => {
    const store = await storeWith(
      entry({ key: 'b', kind: 'out', deviceTime: '2026-12-03T04:00:00.000Z' }),
      entry({ key: 'a', kind: 'in', deviceTime: '2026-12-03T01:00:00.000Z' }),
      entry({ key: 'other', companyId: 'c2' }),
    )
    const order: string[] = []
    const progress: string[] = []
    const result = await syncQueue({
      store,
      userId: 'u1',
      companyId: 'c1',
      now: NOW,
      maxAgeHours: 72,
      send: async (item) => {
        order.push(item.key)
        return { outcome: 'sent' }
      },
      onProgress: (done, total) => progress.push(`${done}/${total}`),
    })
    expect(order).toEqual(['a', 'b'])
    expect(progress).toEqual(['1/2', '2/2'])
    expect(result).toEqual({ sent: 2, rejected: [], stopped: false })
    expect(await store.list('u1', 'c1')).toEqual([])
    expect(await store.list('u1', 'c2')).toHaveLength(1)
  })

  it('moves a refused event to the rejected list and goes on', async () => {
    const store = await storeWith(
      entry({ key: 'a' }),
      entry({ key: 'b', kind: 'out', deviceTime: '2026-12-03T02:00:00.000Z' }),
    )
    const outcomes: SendOutcome[] = [
      { outcome: 'rejected', code: 'OFFLINE_EVENT_CONFLICT' },
      { outcome: 'sent' },
    ]
    const result = await syncQueue({
      store,
      userId: 'u1',
      companyId: 'c1',
      now: NOW,
      maxAgeHours: 72,
      send: async () => outcomes.shift() ?? { outcome: 'sent' },
    })
    expect(result.sent).toBe(1)
    expect(result.rejected.map((item) => [item.key, item.lastError])).toEqual([
      ['a', 'OFFLINE_EVENT_CONFLICT'],
    ])
    expect(await store.list('u1', 'c1')).toEqual([
      expect.objectContaining({ key: 'a', status: 'rejected' }),
    ])
  })

  it('keeps the queue after a network error, with a backoff that holds the rest back', async () => {
    const store = await storeWith(
      entry({ key: 'a' }),
      entry({ key: 'b', kind: 'out', deviceTime: '2026-12-03T02:00:00.000Z' }),
    )
    const sent: string[] = []
    const first = await syncQueue({
      store,
      userId: 'u1',
      companyId: 'c1',
      now: NOW,
      maxAgeHours: 72,
      send: async (item) => {
        sent.push(item.key)
        return { outcome: 'retry', code: 'NETWORK_ERROR' }
      },
    })
    expect(first.stopped).toBe(true)
    expect(sent).toEqual(['a'])
    const [waiting] = await store.list('u1', 'c1')
    expect(waiting).toMatchObject({ key: 'a', attempts: 1, nextAttemptAt: NOW + 30_000 })

    // Too early for the retry: nothing is sent, not even the next one.
    await syncQueue({
      store,
      userId: 'u1',
      companyId: 'c1',
      now: NOW + 10_000,
      maxAgeHours: 72,
      send: async (item) => {
        sent.push(item.key)
        return { outcome: 'sent' }
      },
    })
    expect(sent).toEqual(['a'])
  })

  it('drops events older than the policy allows before sending them', async () => {
    const store = await storeWith(entry({ key: 'old', deviceTime: '2026-11-29T00:00:00.000Z' }))
    const result = await syncQueue({
      store,
      userId: 'u1',
      companyId: 'c1',
      now: NOW,
      maxAgeHours: 72,
      send: async () => ({ outcome: 'sent' }),
    })
    expect(result.rejected.map((item) => item.lastError)).toEqual(['OFFLINE_EVENT_TOO_OLD'])
  })

  it('keeps everything without a session', async () => {
    const store = await storeWith(entry({ key: 'a' }))
    const result = await syncQueue({
      store,
      userId: 'u1',
      companyId: 'c1',
      now: NOW,
      maxAgeHours: 72,
      send: async () => ({ outcome: 'unauthenticated' }),
    })
    expect(result).toEqual({ sent: 0, rejected: [], stopped: true })
    expect(await store.list('u1', 'c1')).toEqual([expect.objectContaining({ status: 'queued' })])
  })
})

describe('retryDelayMs and correctedTime', () => {
  it('backs off from 30 seconds to at most 10 minutes', () => {
    expect(retryDelayMs(1)).toBe(30_000)
    expect(retryDelayMs(2)).toBe(60_000)
    expect(retryDelayMs(10)).toBe(600_000)
  })

  it('corrects the device time with the stored offset', () => {
    expect(correctedTime({ deviceTime: '2026-12-03T01:00:00.000Z', clockOffsetMs: 90_000 })).toBe(
      Date.parse('2026-12-03T01:01:30.000Z'),
    )
  })
})

describe('combineToday', () => {
  it('turns the next tap into "Absen Pulang" after an offline clock-in', () => {
    const today = todayFixture()
    const combined = combineToday(today, [entry({ key: 'a', clockOffsetMs: 60_000 })])
    expect(combined.state).toBe('clocked_in')
    expect(combined.openEvent?.occurredAt).toBe('2026-12-03T01:01:00.000Z')
    expect(combined.events.map((event) => [event.id, event.flags])).toEqual([['a', ['offline']]])
    expect(combined.pendingKeys.has('a')).toBe(true)
  })

  it('ignores rejected entries and keeps the server state without a queue', () => {
    const today = todayFixture()
    expect(combineToday(today, [entry({ key: 'a', status: 'rejected' })]).state).toBe(
      'not_clocked_in',
    )
  })
})
