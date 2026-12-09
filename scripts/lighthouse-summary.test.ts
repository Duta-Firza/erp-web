import { describe, expect, it } from 'vitest'
import { formatTable, meets, targets, valuesOf } from './lighthouse-summary.mjs'

const report = {
  categories: {
    performance: { score: 0.82 },
    accessibility: { score: 1 },
    'best-practices': { score: 0.96 },
  },
  audits: {
    'largest-contentful-paint': { numericValue: 3120.4 },
    'total-blocking-time': { numericValue: 150 },
    'cumulative-layout-shift': { numericValue: 0.02 },
  },
}

describe('valuesOf', () => {
  it('reads the scores out of 100 and the metrics as measured', () => {
    expect(valuesOf(report)).toEqual({
      performance: 82,
      accessibility: 100,
      'best-practices': 96,
      'largest-contentful-paint': 3120.4,
      'total-blocking-time': 150,
      'cumulative-layout-shift': 0.02,
    })
  })

  it('gives null for a missing category or audit', () => {
    expect(valuesOf({ categories: {}, audits: {} }).performance).toBeNull()
  })
})

describe('meets', () => {
  it('treats scores as minimums and metrics as maximums', () => {
    const [performance, , , lcp] = targets
    if (!performance || !lcp) throw new Error('targets changed')
    expect(meets(performance, 90)).toBe(true)
    expect(meets(performance, 89)).toBe(false)
    expect(meets(lcp, 2500)).toBe(true)
    expect(meets(lcp, 2501)).toBe(false)
    expect(meets(lcp, null)).toBe(false)
  })
})

describe('formatTable', () => {
  it('shows each URL with its values and marks the missed targets', () => {
    const table = formatTable([{ url: 'http://localhost:4192/df', values: valuesOf(report) }])

    expect(table).toContain('| /df | :x: 82 | 100 | 96 | :x: 3.12 s | 0.15 s | 0.020 |')
    expect(table).toContain('Targets: Performance ≥ 90, Accessibility ≥ 95')
    expect(table).toContain('The merge gate is the per-page floor in lighthouserc.json.')
  })
})
