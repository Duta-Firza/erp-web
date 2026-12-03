import { describe, expect, it } from 'vitest'
import { formatDistance, haversineM, nearestArea, roundCoordinate } from './geo'

const monas = { latitude: -6.175392, longitude: 106.827153 }

describe('haversineM', () => {
  it('is zero for the same point', () => {
    expect(haversineM(monas, monas)).toBe(0)
  })

  it('measures a short distance in metres', () => {
    // 0.0001° of latitude is about 11.1 m.
    const north = { latitude: monas.latitude + 0.0001, longitude: monas.longitude }
    expect(haversineM(monas, north)).toBeCloseTo(11.12, 1)
  })

  it('measures Jakarta to Makassar in the right range', () => {
    const makassar = { latitude: -5.147665, longitude: 119.432731 }
    const km = haversineM(monas, makassar) / 1000
    expect(km).toBeGreaterThan(1390)
    expect(km).toBeLessThan(1410)
  })

  it('is symmetric', () => {
    const bekasi = { latitude: -6.238263, longitude: 106.975573 }
    expect(haversineM(monas, bekasi)).toBeCloseTo(haversineM(bekasi, monas), 6)
  })
})

describe('nearestArea', () => {
  const areas = [
    { id: 'bks', name: 'Gudang Bekasi', latitude: -6.238263, longitude: 106.975573, radiusM: 150 },
    { id: 'hq', name: 'Kantor Pusat', latitude: -6.175392, longitude: 106.827153, radiusM: 100 },
  ]

  it('is undefined without areas', () => {
    expect(nearestArea(monas, [])).toBeUndefined()
  })

  it('picks the closest area and says whether the point is inside its radius', () => {
    const near = { latitude: -6.175392 + 0.0003, longitude: 106.827153 }
    const result = nearestArea(near, areas)
    expect(result?.area.id).toBe('hq')
    expect(result?.distanceM).toBe(33)
    expect(result?.within).toBe(true)
  })

  it('reports a point outside every radius', () => {
    const far = { latitude: -6.2, longitude: 106.85 }
    const result = nearestArea(far, areas)
    expect(result?.area.id).toBe('hq')
    expect(result?.within).toBe(false)
    expect(result?.distanceM).toBeGreaterThan(1000)
  })

  it('counts the radius edge as inside', () => {
    const area = { ...areas[1], radiusM: 33 } as (typeof areas)[number]
    const edge = { latitude: -6.175392 + 0.0003, longitude: 106.827153 }
    expect(nearestArea(edge, [area])?.within).toBe(true)
  })
})

describe('roundCoordinate', () => {
  it('keeps six decimals', () => {
    expect(roundCoordinate(-6.1753924)).toBe(-6.175392)
    expect(roundCoordinate(106.8271538)).toBe(106.827154)
  })
})

describe('formatDistance', () => {
  it('shows metres under a kilometre', () => {
    expect(formatDistance(35.4, 'id')).toBe('35 m')
    expect(formatDistance(0, 'id')).toBe('0 m')
    expect(formatDistance(999.4, 'en')).toBe('999 m')
  })

  it('shows kilometres with one decimal in the language format', () => {
    expect(formatDistance(2345, 'id')).toBe('2,3 km')
    expect(formatDistance(2345, 'en')).toBe('2.3 km')
    expect(formatDistance(999.6, 'id')).toBe('1 km')
  })

  it('drops the decimal from 10 km', () => {
    expect(formatDistance(12_480, 'id')).toBe('12 km')
  })
})
