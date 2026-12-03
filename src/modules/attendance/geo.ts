import { formatLocale } from '@/lib/format'

/*
 * Distances for clock events (ATT-04). The API computes the authoritative nearest location and
 * distance when it stores an event; the app computes the same with the same formula to show them
 * before sending, so the employee sees where they are about to clock in.
 */

/** A point in WGS 84 degrees. */
export interface GeoPoint {
  latitude: number
  longitude: number
}

/** A work location as the nearest-location search needs it. */
export interface GeoArea extends GeoPoint {
  id: string
  name: string
  radiusM: number
}

/** The mean Earth radius in metres. */
const EARTH_RADIUS_M = 6_371_000

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180
}

/** The great-circle distance between two points in metres (haversine formula). */
export function haversineM(from: GeoPoint, to: GeoPoint): number {
  const dLat = toRadians(to.latitude - from.latitude)
  const dLon = toRadians(to.longitude - from.longitude)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) * Math.cos(toRadians(to.latitude)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)))
}

export interface NearestArea<T extends GeoArea> {
  area: T
  /** Whole metres, as the API stores `distance_m`. */
  distanceM: number
  /** Inside the area's radius (`distance_m <= radius_m`). */
  within: boolean
}

/**
 * The nearest of `areas` to `point`, or undefined when there are none. Ties keep the first one, so
 * the result is stable for the same input.
 */
export function nearestArea<T extends GeoArea>(
  point: GeoPoint,
  areas: readonly T[],
): NearestArea<T> | undefined {
  let best: NearestArea<T> | undefined
  for (const area of areas) {
    const distanceM = Math.round(haversineM(point, area))
    if (!best || distanceM < best.distanceM) {
      best = { area, distanceM, within: distanceM <= area.radiusM }
    }
  }
  return best
}

/** Six decimals (about 0.1 m), the precision the API stores for clock events. */
export function roundCoordinate(value: number): number {
  return Math.round(value * 1e6) / 1e6
}

/**
 * A distance for people: "35 m" under a kilometre, "2,3 km" up to 10 km and "12 km" beyond, in
 * the UI language's number format.
 */
export function formatDistance(meters: number, language: string): string {
  const locale = formatLocale(language)
  const rounded = Math.max(0, Math.round(meters))
  if (rounded < 1000) {
    return new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: 'meter',
      unitDisplay: 'short',
      maximumFractionDigits: 0,
    }).format(rounded)
  }
  const kilometers = meters / 1000
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'kilometer',
    unitDisplay: 'short',
    maximumFractionDigits: kilometers < 10 ? 1 : 0,
  }).format(kilometers)
}
