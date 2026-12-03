import 'leaflet/dist/leaflet.css'
import './map.css'
import L from 'leaflet'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AttributionControl,
  Circle,
  MapContainer,
  Marker,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
  ZoomControl,
} from 'react-leaflet'
import type { LocationMapProps, MapPoint } from './types'

/*
 * The Leaflet map behind LocationMap (loaded lazily, so pages without a map do not download
 * Leaflet). OpenStreetMap tiles, display and picking only (frontend-architecture.md). Tiles are
 * plain cross-origin image requests: the service worker neither precaches nor caches them.
 */

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
/** Indonesia, when there is nothing to show yet. */
const DEFAULT_CENTER: L.LatLngTuple = [-2.5, 118]
const DEFAULT_ZOOM = 4
/** Close enough to see streets around a pin. */
const PIN_ZOOM = 16

const pinIcon = L.divIcon({
  className: 'location-pin',
  html: '<svg viewBox="0 0 24 32" width="32" height="40" aria-hidden="true"><path d="M12 0C5.4 0 0 5.3 0 11.9 0 20.8 12 32 12 32s12-11.2 12-20.1C24 5.3 18.6 0 12 0Z"/><circle cx="12" cy="12" r="4.5"/></svg>',
  iconSize: [32, 40],
  iconAnchor: [16, 40],
})

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
}

/** Six decimals (about 11 cm), the precision the API stores. */
function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6
}

/** A smaller pin for labelled markers, coloured by tone in map.css. */
function markerIcon(tone: 'default' | 'warning'): L.DivIcon {
  return L.divIcon({
    className: `location-marker location-marker-${tone}`,
    html: '<svg viewBox="0 0 24 32" width="24" height="30" aria-hidden="true"><path d="M12 0C5.4 0 0 5.3 0 11.9 0 20.8 12 32 12 32s12-11.2 12-20.1C24 5.3 18.6 0 12 0Z"/><circle cx="12" cy="12" r="4.5"/></svg>',
    iconSize: [24, 30],
    iconAnchor: [12, 30],
    tooltipAnchor: [0, -26],
  })
}

/** Calls `onPick` with the tapped point. */
function PickHandler({ onPick }: { onPick: (point: MapPoint) => void }) {
  useMapEvents({
    click(event) {
      const point = event.latlng.wrap()
      onPick({ latitude: round6(point.lat), longitude: round6(point.lng) })
    },
  })
  return null
}

/** Keeps Leaflet's size in step with its container (dialogs animate, layouts change). */
function SizeWatcher() {
  const map = useMap()
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])
  return null
}

/** Brings the pin into view when it moves outside the map or the map is zoomed far out. */
function FollowPin({ point }: { point: MapPoint }) {
  const map = useMap()
  const { latitude, longitude } = point
  useEffect(() => {
    const target = L.latLng(latitude, longitude)
    if (!map.getBounds().contains(target) || map.getZoom() < PIN_ZOOM - 2) {
      map.setView(target, Math.max(map.getZoom(), PIN_ZOOM))
    }
  }, [map, latitude, longitude])
  return null
}

/** Shows every circle once, when the set of locations changes. */
function FitCircles({ bounds }: { bounds: L.LatLngBounds | undefined }) {
  const map = useMap()
  const key = bounds?.toBBoxString()
  // biome-ignore lint/correctness/useExhaustiveDependencies: refit only when the area changes (key)
  useEffect(() => {
    if (bounds?.isValid()) map.fitBounds(bounds, { padding: [24, 24], maxZoom: PIN_ZOOM })
  }, [map, key])
  return null
}

/** Reports tiles that fail to load (offline, blocked), so the map can say why it is blank. */
function TileErrors({ onError }: { onError: () => void }) {
  useMapEvents({ tileerror: onError })
  return null
}

export default function LeafletMap({ value, circles, markers, onPick }: LocationMapProps) {
  const { t } = useTranslation()
  const [tilesFailed, setTilesFailed] = useState(false)
  const attribution = `&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">${escapeHtml(t('map.attribution'))}</a>`

  const bounds = useMemo(() => {
    if (!circles?.length && !markers?.length) return undefined
    const all = L.latLngBounds([])
    for (const circle of circles ?? []) {
      all.extend(L.latLng(circle.latitude, circle.longitude).toBounds(circle.radiusM * 2))
    }
    // A lone marker still gets some area around it (about 200 m).
    for (const marker of markers ?? []) {
      all.extend(L.latLng(marker.latitude, marker.longitude).toBounds(200))
    }
    return all
  }, [circles, markers])

  const initial = value
    ? { center: [value.latitude, value.longitude] as L.LatLngTuple, zoom: PIN_ZOOM }
    : { center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM }

  return (
    <div className="relative size-full">
      <MapContainer
        center={initial.center}
        zoom={initial.zoom}
        zoomControl={false}
        attributionControl={false}
        scrollWheelZoom={false}
        className="size-full"
      >
        <TileLayer
          url={TILE_URL}
          attribution={attribution}
          maxZoom={19}
          referrerPolicy="strict-origin-when-cross-origin"
          crossOrigin
        />
        <AttributionControl position="bottomright" prefix={false} />
        <ZoomControl
          position="topright"
          zoomInTitle={t('map.zoomIn')}
          zoomOutTitle={t('map.zoomOut')}
        />
        <SizeWatcher />
        <TileErrors onError={() => setTilesFailed(true)} />
        {onPick && <PickHandler onPick={onPick} />}
        {circles?.map((circle) => (
          <Circle
            key={circle.id}
            center={[circle.latitude, circle.longitude]}
            radius={circle.radiusM}
            // Leaflet applies className only when the path is created, so it is not in pathOptions.
            className="location-radius"
          >
            <Tooltip>{circle.label}</Tooltip>
          </Circle>
        ))}
        {/* Hover shows the label; keyboard and screen-reader users get the same facts from
            the list every marker map sits next to, so the pins stay out of the tab order
            (close pins would otherwise be overlapping touch targets). */}
        {markers?.map((marker) => (
          <Marker
            key={marker.id}
            position={[marker.latitude, marker.longitude]}
            icon={markerIcon(marker.tone ?? 'default')}
            title={marker.label}
            keyboard={false}
          >
            <Tooltip>{marker.label}</Tooltip>
          </Marker>
        ))}
        <FitCircles bounds={bounds} />
        {value && (
          <>
            <Circle
              center={[value.latitude, value.longitude]}
              radius={value.radiusM}
              className="location-radius"
              interactive={false}
            />
            <Marker
              position={[value.latitude, value.longitude]}
              icon={pinIcon}
              interactive={false}
              keyboard={false}
            />
            <FollowPin point={value} />
          </>
        )}
      </MapContainer>
      {tilesFailed && (
        <p className="pointer-events-none absolute inset-x-2 top-2 z-[1000] rounded-md bg-background/90 px-3 py-2 text-xs font-medium text-foreground shadow-sm">
          {t('map.tilesFailed')}
        </p>
      )}
    </div>
  )
}
