import { describe, expect, it } from 'vitest'
import { addMonths, monthEnd, parseReportsSearch, periodOf, periodProblem } from './report-search'

describe('report search (ATT-10)', () => {
  it('keeps only known values from the URL', () => {
    expect(
      parseReportsSearch({
        view: 'events',
        from: '2026-12-01',
        to: '2026-12-40',
        type: 'contract',
        arrangement: 'boat',
        status: 'incomplete',
        flags: 'offline,nope,manual',
        q: '  ',
      }),
    ).toEqual({
      view: 'events',
      from: '2026-12-01',
      type: 'contract',
      status: 'incomplete',
      flags: 'offline,manual',
    })
  })

  it('defaults to this month', () => {
    expect(monthEnd('2026-02-10')).toBe('2026-02-28')
    expect(periodOf({}, '2026-12-03')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  })

  it('applies the API period limits', () => {
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28')
    expect(periodProblem('recap', '2026-10-01', '2026-12-31')).toBeNull()
    expect(periodProblem('recap', '2026-10-01', '2027-01-01')).toBe('tooLong')
    expect(periodProblem('daily', '2026-12-01', '2026-12-31')).toBeNull()
    expect(periodProblem('events', '2026-11-30', '2026-12-31')).toBe('tooLong')
    expect(periodProblem('daily', '2026-12-02', '2026-12-01')).toBe('invalid')
  })
})
