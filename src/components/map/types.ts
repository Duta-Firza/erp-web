/** A point on the map, in WGS 84 degrees. */
export interface MapPoint {
  latitude: number
  longitude: number
}

/** A location with its matching radius, drawn as a circle. */
export interface MapCircle extends MapPoint {
  id: string
  radiusM: number
  /** Shown in the circle's tooltip. */
  label: string
}

/** A labelled point, drawn as a small pin (clock events, people on the team map). */
export interface MapMarker extends MapPoint {
  id: string
  /** Shown in the marker's tooltip, for example "08.02 · Masuk". */
  label: string
  /** `warning` for a point that needs attention, for example outside every work location. */
  tone?: 'default' | 'warning'
}

export interface LocationMapProps {
  /** The accessible name of the map, for example "Peta lokasi". */
  label: string
  /** The pin, drawn with its radius circle. */
  value?: MapPoint & { radiusM: number }
  /** Other locations, as circles (the overview map). The map fits them on load. */
  circles?: readonly MapCircle[]
  /**
   * Labelled pins (several points), named on hover and kept out of the tab order: list the same
   * points next to the map. The map fits them, with the circles, on load.
   */
  markers?: readonly MapMarker[]
  /** Makes the map pickable: a tap or click moves the pin there. */
  onPick?: (point: MapPoint) => void
  className?: string
}
