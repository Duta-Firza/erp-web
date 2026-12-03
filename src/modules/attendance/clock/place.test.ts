import { describe, expect, it } from 'vitest'
import { eventFixture } from '@/test/fixtures/attendance'
import { eventAddress, formatCoordinates } from './place'

const outside = eventFixture({
  id: 'e1',
  kind: 'in',
  occurredAt: '2026-12-03T01:00:00Z',
  location: { latitude: -6.2088, longitude: 106.8456, accuracyM: 15 },
  withinLocation: false,
})

describe('eventAddress', () => {
  it('shows the address of an outside event', () => {
    expect(
      eventAddress({ ...outside, address: 'Jl. Jend. Sudirman No. 5, Karet Tengsin' }, 'id'),
    ).toBe('Jl. Jend. Sudirman No. 5, Karet Tengsin')
  })

  it('falls back to the coordinates while there is no address', () => {
    expect(eventAddress(outside, 'id')).toBe('-6,20880, 106,84560')
    expect(eventAddress(outside, 'en')).toBe('-6.20880, 106.84560')
  })

  it('says nothing for events inside a location or without coordinates', () => {
    expect(eventAddress({ ...outside, withinLocation: true, address: 'x' }, 'id')).toBeUndefined()
    // Queued offline, not judged yet: no coordinates under "Lokasi tercatat".
    expect(eventAddress({ ...outside, withinLocation: null, address: null }, 'id')).toBeUndefined()
    expect(eventAddress({ ...outside, location: null }, 'id')).toBeUndefined()
  })
})

describe('formatCoordinates', () => {
  it('keeps five decimals without grouping', () => {
    expect(formatCoordinates(-6.2, 106.84, 'id')).toBe('-6,20000, 106,84000')
  })
})
