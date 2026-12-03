import { describe, expect, it } from 'vitest'
import { i18n } from '@/i18n'
import { week } from '@/test/fixtures/schedules'
import { formatDuration, halfDayMidpoint, weekSummary } from './schedule-format'

const t = i18n.getFixedT('id')
const ta = i18n.getFixedT('id', 'attendance')

const fixed = (start: string, end: string) => ({
  working: true,
  start,
  end,
  requiredMinutes: null,
  latestStart: null,
})
const off = { working: false, start: null, end: null, requiredMinutes: null, latestStart: null }

describe('weekSummary', () => {
  it('reads office hours as a weekday range', () => {
    const office = fixed('08:00', '17:00')
    expect(weekSummary(t, ta, week([office, office, office, office, office]))).toBe(
      'Sen–Jum · 08:00–17:00',
    )
  })

  it('groups days with the same times, and lists short runs', () => {
    const early = fixed('07:00', '15:00')
    const half = fixed('07:00', '12:00')
    expect(weekSummary(t, ta, week([early, early, early, early, early, half]))).toBe(
      'Sen–Jum · 07:00–15:00; Sab · 07:00–12:00',
    )
    expect(weekSummary(t, ta, week([early, off, early, off, early]))).toBe(
      'Sen, Rab, Jum · 07:00–15:00',
    )
  })

  it('reads flexible days by their hours and latest start', () => {
    const flexible = {
      working: true,
      start: null,
      end: null,
      requiredMinutes: 450,
      latestStart: '10:00',
    }
    expect(weekSummary(t, ta, week([flexible, flexible]))).toBe(
      'Sen, Sel · 7 jam 30 menit, masuk paling lambat 10:00',
    )
  })

  it('is a dash without working days', () => {
    expect(weekSummary(t, ta, week([]))).toBe('—')
  })
})

describe('formatDuration', () => {
  it('reads minutes as hours and minutes', () => {
    expect(formatDuration(ta, 60)).toBe('1 jam')
    expect(formatDuration(ta, 45)).toBe('45 menit')
    expect(formatDuration(ta, 0)).toBe('0 menit')
  })
})

describe('halfDayMidpoint', () => {
  it('splits a fixed day in the middle, rounded down to the minute', () => {
    expect(halfDayMidpoint('08:00', '17:00')).toBe('12:30')
    expect(halfDayMidpoint('08:00', '16:59')).toBe('12:29')
    expect(halfDayMidpoint('07:30', '12:00')).toBe('09:45')
  })

  it('handles a day that ends after midnight', () => {
    expect(halfDayMidpoint('22:00', '06:00')).toBe('02:00')
  })
})
