import { describe, expect, it } from 'vitest'
import { formatTaxId, normalizeTaxId } from './npwp'

describe('NPWP', () => {
  it('formats 15 and 16 digits', () => {
    expect(formatTaxId('012345678901000')).toBe('01.234.567.8-901.000')
    expect(formatTaxId('3171012345678901')).toBe('3171 0123 4567 8901')
    expect(formatTaxId('123')).toBe('123')
  })

  it('strips dots, dashes and spaces', () => {
    expect(normalizeTaxId('01.234.567.8-901.000')).toBe('012345678901000')
    expect(normalizeTaxId(' 3171 0123 4567 8901 ')).toBe('3171012345678901')
  })
})
