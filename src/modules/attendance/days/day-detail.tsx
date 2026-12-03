import { XIcon } from 'lucide-react'
import { type ReactNode, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useListWorkLocations } from '@/api/generated/endpoints/work-locations/work-locations'
import type { AttendanceDayDetail } from '@/api/generated/model'
import { LocationMap, type MapCircle, type MapMarker } from '@/components/map'
import { type QueryLike, QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ClockEventRow, GeocodingAttribution } from '../clock/event-row'
import { formatLongDay, formatTime } from '../dates'
import { DayStatusBadge, DayTimingBadges, useDayPlan, useHoursMinutes } from './day-parts'

interface DayDetailViewProps {
  detail: AttendanceDayDetail
  /** Actions for the day, for example "Catat absen pulang" (ATT-11). */
  actions?: ReactNode
}

/**
 * One attendance day (ATT-08): the status and plan, the minutes, every clock event with its place,
 * flags and note, and a small map of the day's own coordinates (lazy, only when there are some),
 * with the company's work locations for context.
 */
export function DayDetailView({ detail, actions }: DayDetailViewProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const hours = useHoursMinutes()
  const plan = useDayPlan()
  const { day, events } = detail
  const located = events.filter((event) => event.location !== null)
  const locations = useListWorkLocations({ limit: 100 }, { query: { enabled: located.length > 0 } })
  const circles = useMemo<MapCircle[]>(
    () =>
      (locations.data?.data ?? []).map((location) => ({
        id: location.id,
        latitude: location.latitude,
        longitude: location.longitude,
        radiusM: location.radiusM,
        label: location.name,
      })),
    [locations.data],
  )
  const markers: MapMarker[] = located.flatMap((event) =>
    event.location
      ? [
          {
            id: event.id,
            latitude: event.location.latitude,
            longitude: event.location.longitude,
            label: `${formatTime(event.occurredAt, language, day.timezone)} · ${t(`kinds.${event.kind}`)}`,
            tone: event.flags.includes('outside_location')
              ? ('warning' as const)
              : ('default' as const),
          },
        ]
      : [],
  )
  const minutes = [
    { id: 'presence', value: day.presenceMinutes },
    { id: 'worked', value: day.workedMinutes },
    { id: 'late', value: day.lateMinutes },
    { id: 'earlyOut', value: day.earlyOutMinutes },
    ...(day.schedule?.type === 'flexible'
      ? [{ id: 'short' as const, value: day.shortMinutes }]
      : []),
  ] as const

  return (
    <div className="grid min-w-0 gap-5">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {day.status && <DayStatusBadge status={day.status} />}
          <DayTimingBadges day={day} />
        </div>
        <p className="text-sm text-muted-foreground">{plan(day)}</p>
      </div>

      {day.status && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
          {minutes.map((entry) => (
            <div key={entry.id} className="grid gap-0.5">
              <dt className="text-xs text-muted-foreground">{t(`days.minutes.${entry.id}`)}</dt>
              <dd className="text-sm font-medium tabular-nums">
                {entry.value > 0 ? hours(entry.value) : '—'}
              </dd>
            </div>
          ))}
        </dl>
      )}

      <section aria-label={t('days.eventsLabel')} className="grid gap-2">
        <h3 className="text-sm font-semibold">{t('days.events')}</h3>
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('days.noEvents')}</p>
        ) : (
          <ol className="divide-y overflow-hidden rounded-xl border">
            {events.map((event) => (
              <ClockEventRow key={event.id} event={event} timeZone={day.timezone} />
            ))}
          </ol>
        )}
        <GeocodingAttribution events={events} />
      </section>

      {markers.length > 0 && (
        <LocationMap
          label={t('days.map')}
          markers={markers}
          circles={circles}
          className="h-48 md:h-56"
        />
      )}
      {actions}
    </div>
  )
}

interface DayDetailFrameProps {
  /** The open day (`YYYY-MM-DD`), or undefined when none is. */
  date: string | undefined
  /** `sheet`: a bottom sheet (phones). `panel`: beside the calendar or list. */
  variant: 'sheet' | 'panel'
  onClose: () => void
  query: QueryLike & { data: AttendanceDayDetail | undefined }
  actions?: ReactNode
}

/** The day detail in a bottom sheet (phones) or a side panel (tablet and desktop). */
export function DayDetailFrame({ date, variant, onClose, query, actions }: DayDetailFrameProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const title = date ? formatLongDay(date, language) : ''
  const body = (
    <QueryStates
      query={query}
      loading={
        <div className="grid gap-3" aria-busy="true">
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      }
    >
      {query.data && <DayDetailView detail={query.data} actions={actions} />}
    </QueryStates>
  )

  if (variant === 'sheet') {
    return (
      <ResponsiveDialog
        open={date !== undefined}
        onOpenChange={(open) => {
          if (!open) onClose()
        }}
        title={title}
      >
        {body}
      </ResponsiveDialog>
    )
  }
  if (!date) return null
  return (
    <aside
      aria-label={t('days.detail')}
      className="min-w-0 rounded-xl border bg-card p-4 md:sticky md:top-8"
    >
      <div className="mb-4 flex items-start justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        <Button type="button" variant="ghost" size="icon" className="-mt-2 -mr-2" onClick={onClose}>
          <XIcon aria-hidden="true" />
          <span className="sr-only">{t('days.closeDetail')}</span>
        </Button>
      </div>
      {body}
    </aside>
  )
}
