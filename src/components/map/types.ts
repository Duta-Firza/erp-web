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

export interface LocationMapProps {
  /** The accessible name of the map, for example "Peta lokasi". */
  label: string
  /** The pin, drawn with its radius circle. */
  value?: MapPoint & { radiusM: number }
  /** Other locations, as circles (the overview map). The map fits them on load. */
  circles?: readonly MapCircle[]
  /** Makes the map pickable: a tap or click moves the pin there. */
  onPick?: (point: MapPoint) => void
  className?: string
}
