/*
 * Coordinate input for work locations (ORG-04). People type coordinates copied from a map app, in
 * either decimal notation: "-6.175392" or the Indonesian "-6,175392". The API stores six decimals.
 */

export const RADIUS_MIN_M = 25
export const RADIUS_MAX_M = 2000
export const RADIUS_DEFAULT_M = 100

/** A decimal number from text, accepting a comma as the decimal separator. NaN when invalid. */
export function parseDecimal(text: string): number {
  const trimmed = text.trim().replace(/\s/g, '')
  if (trimmed === '') return Number.NaN
  const normalized = trimmed.includes('.') ? trimmed : trimmed.replace(',', '.')
  if (!/^[-+]?\d+(\.\d+)?$/.test(normalized)) return Number.NaN
  return Number(normalized)
}

export function isLatitude(value: number): boolean {
  return Number.isFinite(value) && value >= -90 && value <= 90
}

export function isLongitude(value: number): boolean {
  return Number.isFinite(value) && value >= -180 && value <= 180
}

/** Six decimals, about 11 cm: the precision the API stores. */
export function roundCoordinate(value: number): number {
  return Math.round(value * 1e6) / 1e6
}

/** How a coordinate is shown in a field: up to six decimals, without trailing zeros. */
export function formatCoordinate(value: number): string {
  return String(roundCoordinate(value))
}

/**
 * A pasted pair such as "-6.175392, 106.827153" (as map apps copy it), split into latitude and
 * longitude. The parts are separated by a comma and a space, a semicolon or spaces, so a single
 * value with a decimal comma ("-6,2") is not mistaken for a pair. Undefined when not a valid pair.
 */
export function parseCoordinatePair(
  text: string,
): { latitude: number; longitude: number } | undefined {
  const match = /^\s*([-+]?\d+(?:\.\d+)?)\s*(?:,\s+|;\s*|\s+)([-+]?\d+(?:\.\d+)?)\s*$/.exec(text)
  if (!match?.[1] || !match[2]) return undefined
  const latitude = Number(match[1])
  const longitude = Number(match[2])
  return isLatitude(latitude) && isLongitude(longitude) ? { latitude, longitude } : undefined
}
