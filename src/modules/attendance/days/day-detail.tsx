import { Link } from '@tanstack/react-router'
import { PlaneLandingIcon, XIcon } from 'lucide-react'
import { type ReactNode, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useListWorkLocations } from '@/api/generated/endpoints/work-locations/work-locations'
import type { AttendanceDay, AttendanceDayDetail } from '@/api/generated/model'
import { useActiveCompany } from '@/app/navigation'
import { LocationMap, type MapCircle, type MapMarker } from '@/components/map'
import { type QueryLike, QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ClockEventRow, GeocodingAttribution } from '../clock/event-row'
import { formatLongDay, formatTime } from '../dates'
import {
  DayLeaveLine,
  DayStatusBadge,
  DayTimingBadges,
  HalfLeaveBadge,
  useDayPlan,
  useHoursMinutes,
} from './day-parts'

/** Whose day it is: the signed-in employee's own (My attendance) or someone else's (team, HR). */
export type DayPerspective = 'self' | 'other'

interface DayDetailViewProps {
  detail: AttendanceDayDetail
  /** Actions for the day, for example "Catat absen pulang" (ATT-11). */
  actions?: ReactNode
  perspective?: DayPerspective
}

/**
 * The day's approved leave (ATT-13): the type and portion, "Lihat pengajuan cuti", and when there
 * were clock events on a full day of leave, the hint to cancel it.
 */
function DayLeaveBlock({ day, perspective }: { day: AttendanceDay; perspective: DayPerspective }) {
  const { t } = useTranslation('attendance')
  const company = useActiveCompany()
  if (!day.leave) return null
  return (
    <section aria-label={t('days.leave.label')} className="grid gap-2 rounded-xl border p-3">
      <DayLeaveLine leave={day.leave} className="font-medium text-foreground" />
      {day.flags.includes('clocked_on_leave') && (
        <p className="flex items-start gap-2 text-sm text-warning">
          <PlaneLandingIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {perspective === 'self'
            ? t('days.leave.clockedOnLeave')
            : t('days.leave.clockedOnLeaveOther')}
        </p>
      )}
      {company && (
        <Link
          to="/$company/leave/requests/$requestId"
          params={{ company: company.code.toLowerCase(), requestId: day.leave.requestId }}
          className="flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline md:min-h-0"
        >
          {t('days.leave.viewRequest')}
        </Link>
      )}
    </section>
  )
}

/**
 * One attendance day (ATT-08): the status and plan, the minutes, every clock event with its place,
 * flags and note, and a small map of the day's own coordinates (lazy, only when there are some),
 * with the company's work locations for context.
 */
export function DayDetailView({ detail, actions, perspective = 'self' }: DayDetailViewProps) {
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
          <HalfLeaveBadge leave={day.leave} />
          <DayTimingBadges day={day} />
        </div>
        <p className="text-sm text-muted-foreground">{plan(day)}</p>
      </div>

      <DayLeaveBlock day={day} perspective={perspective} />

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
  perspective?: DayPerspective
}

/** The day detail in a bottom sheet (phones) or a side panel (tablet and desktop). */
export function DayDetailFrame({
  date,
  variant,
  onClose,
  query,
  actions,
  perspective,
}: DayDetailFrameProps) {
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
      {query.data && (
        <DayDetailView detail={query.data} actions={actions} perspective={perspective} />
      )}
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
