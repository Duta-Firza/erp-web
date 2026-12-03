import { MapIcon, WifiOffIcon } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { Skeleton } from '@/components/ui/skeleton'
import { useOnlineStatus } from '@/lib/use-online-status'
import { cn } from '@/lib/utils'
import type { LocationMapProps } from './types'

export type { LocationMapProps, MapCircle, MapMarker, MapPoint } from './types'

const LeafletMap = lazy(() => import('./leaflet-map'))

/**
 * A map with an optional pin and radius circle (work locations), or the circles of several
 * locations. Fluid width and a fixed height, so it never causes horizontal scrolling. Offline,
 * it shows a notice instead: tiles need the network, and the coordinate fields keep working.
 */
export function LocationMap({ className, ...props }: LocationMapProps) {
  const { t } = useTranslation()
  const online = useOnlineStatus()

  return (
    <section
      aria-label={props.label}
      className={cn(
        'location-map relative h-56 w-full min-w-0 overflow-hidden rounded-xl border bg-muted md:h-72',
        className,
      )}
    >
      {online ? (
        <Suspense fallback={<Skeleton className="size-full rounded-none" />}>
          <LeafletMap {...props} />
        </Suspense>
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-2 px-6 text-center">
          <WifiOffIcon className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium">{t('map.offlineTitle')}</p>
          <p className="text-sm text-muted-foreground">
            {props.onPick ? t('map.offlinePick') : t('map.offline')}
          </p>
        </div>
      )}
    </section>
  )
}

/** A placeholder of the map's size, for skeleton screens. */
export function LocationMapSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex h-56 w-full items-center justify-center rounded-xl border bg-muted md:h-72',
        className,
      )}
    >
      <MapIcon className="size-6 text-muted-foreground" aria-hidden="true" />
    </div>
  )
}
