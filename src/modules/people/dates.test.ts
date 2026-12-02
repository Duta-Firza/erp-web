import { describe, expect, it } from 'vitest'
import { formatDay, isDay, todayIn } from './dates'

describe('employment dates', () => {
  it('takes today in the company timezone', () => {
    // 2026-12-02 23:30 UTC is already 3 December in Jakarta (UTC+7) and Jayapura (UTC+9).
    const instant = new Date('2026-12-02T23:30:00Z')
    expect(todayIn('Asia/Jakarta', instant)).toBe('2026-12-03')
    expect(todayIn('Asia/Jayapura', instant)).toBe('2026-12-03')
    expect(todayIn('UTC', instant)).toBe('2026-12-02')
  })

  it('formats a calendar date without shifting it', () => {
    expect(formatDay('2026-01-05', 'id')).toBe('5 Jan 2026')
    expect(formatDay('2026-01-05', 'en')).toBe('5 Jan 2026')
  })

  it('validates calendar dates', () => {
    expect(isDay('2026-02-28')).toBe(true)
    expect(isDay('2026-02-30')).toBe(false)
    expect(isDay('2026-2-3')).toBe(false)
  })
})
