import { describe, expect, it } from 'vitest'
import {
  formatCoordinate,
  isLatitude,
  isLongitude,
  parseCoordinatePair,
  parseDecimal,
  roundCoordinate,
} from './coordinates'

describe('coordinates', () => {
  it('parses decimals with a dot or an Indonesian comma', () => {
    expect(parseDecimal('-6.175392')).toBe(-6.175392)
    expect(parseDecimal('-6,175392')).toBe(-6.175392)
    expect(parseDecimal(' 106.8 ')).toBe(106.8)
    expect(parseDecimal('')).toBeNaN()
    expect(parseDecimal('abc')).toBeNaN()
    expect(parseDecimal('1.2.3')).toBeNaN()
    expect(parseDecimal('1,2,3')).toBeNaN()
  })

  it('checks the ranges', () => {
    expect(isLatitude(-90)).toBe(true)
    expect(isLatitude(90.000001)).toBe(false)
    expect(isLongitude(-180)).toBe(true)
    expect(isLongitude(180.5)).toBe(false)
    expect(isLatitude(Number.NaN)).toBe(false)
  })

  it('rounds and formats to six decimals', () => {
    expect(roundCoordinate(-6.1753924999)).toBe(-6.175392)
    expect(formatCoordinate(106.8271534)).toBe('106.827153')
    expect(formatCoordinate(-6.5)).toBe('-6.5')
  })

  it('splits a pasted pair', () => {
    expect(parseCoordinatePair('-6.175392, 106.827153')).toEqual({
      latitude: -6.175392,
      longitude: 106.827153,
    })
    expect(parseCoordinatePair('-6.175392 106.827153')).toEqual({
      latitude: -6.175392,
      longitude: 106.827153,
    })
    expect(parseCoordinatePair('-6.175392;106.827153')).toEqual({
      latitude: -6.175392,
      longitude: 106.827153,
    })
    expect(parseCoordinatePair('-6,2')).toBeUndefined()
    expect(parseCoordinatePair('-6.17')).toBeUndefined()
    expect(parseCoordinatePair('95, 10')).toBeUndefined()
  })
})
