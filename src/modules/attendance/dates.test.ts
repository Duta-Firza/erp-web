import { describe, expect, it } from 'vitest'
import {
  daysBetween,
  formatMonth,
  formatTime,
  groupByMonth,
  rangeLength,
  shortTime,
  yearIn,
} from './dates'

describe('groupByMonth', () => {
  it('groups dates by month in their order', () => {
    const groups = groupByMonth([
      { date: '2027-01-01', name: 'Tahun Baru' },
      { date: '2027-03-29', name: 'Nyepi' },
      { date: '2027-03-30', name: 'Cuti bersama Nyepi' },
      { date: '2027-05-01', name: 'Hari Buruh' },
    ])
    expect(groups.map((group) => group.month)).toEqual(['2027-01', '2027-03', '2027-05'])
    expect(groups[1]?.items.map((item) => item.name)).toEqual(['Nyepi', 'Cuti bersama Nyepi'])
  })

  it('is empty without items', () => {
    expect(groupByMonth([])).toEqual([])
  })
})

describe('formatMonth', () => {
  it('names the month in the UI language', () => {
    expect(formatMonth('2027-01', 'id')).toBe('Januari 2027')
    expect(formatMonth('2027-01', 'en')).toBe('January 2027')
  })
})

describe('ranges', () => {
  it('expands a range day by day, across months', () => {
    expect(daysBetween('2027-01-30', '2027-02-02')).toEqual([
      '2027-01-30',
      '2027-01-31',
      '2027-02-01',
      '2027-02-02',
    ])
    expect(daysBetween('2027-01-30')).toEqual(['2027-01-30'])
  })

  it('counts the days in a range', () => {
    expect(rangeLength('2027-01-01')).toBe(1)
    expect(rangeLength('2027-01-01', '2027-01-31')).toBe(31)
    expect(rangeLength('2027-01-01', '2027-02-01')).toBe(32)
  })
})

describe('times', () => {
  it('formats a time of day in the attendance timezone', () => {
    const iso = '2026-12-03T01:02:00Z'
    expect(formatTime(iso, 'id', 'Asia/Jakarta')).toBe('08.02')
    expect(formatTime(iso, 'en', 'Asia/Makassar')).toBe('09:02')
  })

  it('cuts seconds from API times', () => {
    expect(shortTime('08:00:00')).toBe('08:00')
    expect(shortTime('17:30')).toBe('17:30')
  })

  it('gives the year in a timezone', () => {
    // 31 Dec 2026, 20:00 UTC is already 2027 in Jakarta (UTC+7).
    const now = new Date('2026-12-31T20:00:00Z')
    expect(yearIn('Asia/Jakarta', now)).toBe(2027)
    expect(yearIn('UTC', now)).toBe(2026)
  })
})
