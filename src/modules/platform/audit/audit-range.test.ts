import { describe, expect, it } from 'vitest'
import { displayedRange, rangeQuery, relativeTime, toDateInput } from './audit-range'

describe('audit date range', () => {
  it('defaults to the last 30 days', () => {
    expect(displayedRange(undefined, undefined, new Date(2026, 11, 2, 10))).toEqual({
      from: '2026-11-02',
      to: '2026-12-02',
    })
  })

  it('turns calendar days into an inclusive start and an exclusive end', () => {
    const { from, to } = rangeQuery('2026-11-01', '2026-11-30')
    expect(new Date(from ?? '').getTime()).toBe(new Date(2026, 10, 1).getTime())
    expect(new Date(to ?? '').getTime()).toBe(new Date(2026, 11, 1).getTime())
  })

  it('refuses a reversed range and one longer than a year', () => {
    expect(rangeQuery('2026-12-02', '2026-12-01')).toEqual({ problem: 'invalid' })
    expect(rangeQuery('2025-01-01', '2026-06-01')).toEqual({ problem: 'tooLong' })
  })

  it('leaves missing days to the API', () => {
    expect(rangeQuery(undefined, undefined)).toEqual({ from: undefined, to: undefined })
  })

  it('formats dates for the inputs', () => {
    expect(toDateInput(new Date(2026, 0, 5))).toBe('2026-01-05')
  })

  it('says how long ago something happened', () => {
    const now = Date.parse('2026-12-02T03:00:00Z')
    expect(relativeTime('2026-12-02T02:55:00Z', 'id-ID', now)).toBe('5 menit yang lalu')
    expect(relativeTime('2026-12-01T03:00:00Z', 'en-GB', now)).toBe('yesterday')
  })
})
