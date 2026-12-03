import type { TFunction } from 'i18next'
import type { AttendanceEvent } from '@/api/generated/model'
import { formatDistance, type GeoArea, type NearestArea } from '../geo'

/*
 * Where a clock event happened, in words (ATT-04): "Di Kantor Pusat · 35 m", "Di luar lokasi
 * kerja · 2,3 km dari Kantor Pusat" or "Tanpa lokasi".
 */

/** The place of a stored event, from the API's nearest location and distance. */
export function eventPlace(
  t: TFunction<'attendance'>,
  event: AttendanceEvent,
  language: string,
): string {
  if (!event.location && event.anonymizedAt === null) return t('clock.place.none')
  const nearest = event.nearestLocation
  // The company has no work locations: only that a location was recorded.
  if (!nearest) return t('clock.place.recorded')
  // Anonymized events keep whether they were inside, without the distance.
  if (event.distanceM === null) {
    return event.withinLocation
      ? t('clock.place.inside', { name: nearest.name })
      : t('clock.place.outsideNoDistance')
  }
  const distance = formatDistance(event.distanceM, language)
  return event.withinLocation
    ? t('clock.place.insideDistance', { name: nearest.name, distance })
    : t('clock.place.outside', { name: nearest.name, distance })
}

/** The place of a fresh GPS fix, before sending, from the nearest work location. */
export function fixPlace(
  t: TFunction<'attendance'>,
  nearest: NearestArea<GeoArea> | undefined,
  language: string,
): string | undefined {
  if (!nearest) return undefined
  const distance = formatDistance(nearest.distanceM, language)
  return nearest.within
    ? t('clock.place.insideDistance', { name: nearest.area.name, distance })
    : t('clock.place.outside', { name: nearest.area.name, distance })
}
