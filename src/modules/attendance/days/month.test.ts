import { describe, expect, it } from 'vitest'
import { isMonth, monthGrid, monthIn, shiftMonth, splitMinutes } from './month'

describe('monthGrid', () => {
  it('starts weeks on Monday with empty leading and trailing cells', () => {
    // December 2026 starts on a Tuesday and ends on a Thursday.
    const weeks = monthGrid('2026-12')
    expect(weeks).toHaveLength(5)
    expect(weeks[0]).toEqual([
      null,
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ])
    expect(weeks[4]).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      null,
      null,
      null,
    ])
  })

  it('needs no leading cell when the month starts on a Monday', () => {
    // February 2027 starts on a Monday and has 28 days: exactly four weeks.
    const weeks = monthGrid('2027-02')
    expect(weeks).toHaveLength(4)
    expect(weeks[0]?.[0]).toBe('2027-02-01')
    expect(weeks[3]?.[6]).toBe('2027-02-28')
  })

  it('handles a leap February starting on a Sunday', () => {
    // February 2032 starts on a Sunday.
    const weeks = monthGrid('2032-02')
    expect(weeks[0]?.slice(0, 6)).toEqual([null, null, null, null, null, null])
    expect(weeks[0]?.[6]).toBe('2032-02-01')
    expect(weeks.flat().filter(Boolean)).toHaveLength(29)
  })
})

describe('months', () => {
  it('moves across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
    expect(shiftMonth('2026-03', -14)).toBe('2025-01')
  })

  it('takes the month in a timezone', () => {
    const now = new Date('2026-11-30T20:00:00Z')
    expect(monthIn('Asia/Jakarta', now)).toBe('2026-12')
    expect(monthIn('UTC', now)).toBe('2026-11')
  })

  it('validates YYYY-MM', () => {
    expect(isMonth('2026-12')).toBe(true)
    expect(isMonth('2026-13')).toBe(false)
    expect(isMonth('2026-1')).toBe(false)
  })
})

describe('splitMinutes', () => {
  it('splits whole minutes into hours and minutes', () => {
    expect(splitMinutes(9150)).toEqual({ hours: 152, minutes: 30 })
    expect(splitMinutes(45)).toEqual({ hours: 0, minutes: 45 })
    expect(splitMinutes(-5)).toEqual({ hours: 0, minutes: 0 })
  })
})
