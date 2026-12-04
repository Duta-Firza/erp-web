import type { TFunction } from 'i18next'
import type {
  AttendanceDayFlag,
  AttendanceEvent,
  TeamAttendancePersonPlace,
} from '@/api/generated/model'
import { formatLocale } from '@/lib/format'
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

/** "-6,20880, 106,84560": coordinates with five decimals in the UI language's number format. */
export function formatCoordinates(latitude: number, longitude: number, language: string): string {
  const format = new Intl.NumberFormat(formatLocale(language), {
    minimumFractionDigits: 5,
    maximumFractionDigits: 5,
    useGrouping: false,
  })
  return `${format.format(latitude)}, ${format.format(longitude)}`
}

/**
 * Where an event outside every work location was (ATT-05): its geocoded address, or the
 * coordinates while there is none. Undefined for events inside a location (its name says it),
 * events not judged yet (queued offline, or a company without locations) and events without
 * coordinates.
 */
export function eventAddress(event: AttendanceEvent, language: string): string | undefined {
  if (event.withinLocation !== false) return undefined
  if (event.address) return event.address
  return event.location
    ? formatCoordinates(event.location.latitude, event.location.longitude, language)
    : undefined
}

/** The facts a place in words needs: the nearest location, inside or not, distance, address. */
export interface PlaceFacts {
  nearestLocation: { name: string } | null
  withinLocation: boolean | null
  distanceM: number | null
  address: string | null
}

/**
 * A place from its nearest work location and distance (ATT-09, ATT-10): "Di Kantor Pusat · 20 m",
 * or "Di luar lokasi kerja · 3,1 km dari Kantor Pusat" followed by the address.
 */
export function placeWords(
  t: TFunction<'attendance'>,
  place: PlaceFacts,
  language: string,
): string {
  const nearest = place.nearestLocation
  let label: string
  if (!nearest) label = t('clock.place.recorded')
  else if (place.distanceM === null) {
    label = place.withinLocation
      ? t('clock.place.inside', { name: nearest.name })
      : t('clock.place.outsideNoDistance')
  } else {
    const distance = formatDistance(place.distanceM, language)
    label = place.withinLocation
      ? t('clock.place.insideDistance', { name: nearest.name, distance })
      : t('clock.place.outside', { name: nearest.name, distance })
  }
  return place.withinLocation !== true && place.address ? `${label} · ${place.address}` : label
}

/**
 * The place of a person's latest event in the team view (ATT-09), which carries no coordinates:
 * the location's name and distance, "Di luar lokasi kerja" with the address, or "Tanpa lokasi".
 */
export function teamPlace(
  t: TFunction<'attendance'>,
  place: NonNullable<TeamAttendancePersonPlace>,
  flags: readonly AttendanceDayFlag[],
  language: string,
): string {
  // ATT-12: a corrected event has no place.
  if (place.source === 'correction') return t('event.place')
  if (flags.includes('no_location') && !place.nearestLocation) return t('clock.place.none')
  return placeWords(t, place, language)
}
