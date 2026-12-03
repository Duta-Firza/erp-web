import {
  CalendarClockIcon,
  CalendarOffIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  ClockIcon,
  InfoIcon,
  LocateFixedIcon,
  LogInIcon,
  LogOutIcon,
  MapIcon,
  PencilLineIcon,
  TriangleAlertIcon,
  WifiOffIcon,
} from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetMyAttendanceToday } from '@/api/generated/endpoints/attendance/attendance'
import { useListWorkLocations } from '@/api/generated/endpoints/work-locations/work-locations'
import type { AttendanceEvent, AttendanceEventFlag, AttendanceToday } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { ClockButton } from '@/components/clock-button'
import { ErrorState } from '@/components/error-state'
import { LocationMap, type MapCircle } from '@/components/map'
import { type Status, StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useGeolocationPermission } from '@/lib/use-current-position'
import { useOnlineStatus } from '@/lib/use-online-status'
import { cn } from '@/lib/utils'
import { deviceTimeZone, formatTime, formatToday, shortTime } from '../dates'
import { nearestArea } from '../geo'
import { dayTimes } from '../schedules/schedule-format'
import {
  ConsentSheet,
  LocationHelpButton,
  LocationHelpSheet,
  LowAccuracySheet,
  NoteSheet,
} from './clock-sheets'
import { eventPlace, fixPlace } from './place'
import { serverOffsetMs, useServerNow } from './server-clock'
import { useClock } from './use-clock'

/** Whether the Today card has anything to show: hidden for members without an employment. */
export function isNotAnEmployee(error: unknown): boolean {
  return isApiProblem(error) && error.status === 403 && error.code === 'NOT_AN_EMPLOYEE'
}

/**
 * The Today card on Home (ATT-04): the date and the server's time, today's schedule or holiday,
 * the state, the clock button with its GPS status, a note, and today's events. Hidden (renders
 * nothing) for a member without an active employment (`NOT_AN_EMPLOYEE`).
 */
export function TodayCard({ className }: { className?: string }) {
  const { t } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const today = useGetMyAttendanceToday()

  if (today.data) {
    return (
      <TodayCardContent today={today.data} receivedAt={today.dataUpdatedAt} className={className} />
    )
  }
  if (isNotAnEmployee(today.error)) return null
  return (
    <Card className={className} aria-busy={today.isPending || undefined}>
      <CardContent className="grid gap-4">
        <h2 className="text-base font-semibold">{t('today.title')}</h2>
        {today.isPending ? (
          today.fetchStatus === 'paused' ? (
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <WifiOffIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t('today.offlineLoading')}
            </p>
          ) : (
            <>
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-14 w-full rounded-xl" />
            </>
          )
        ) : (
          <ErrorState
            className="border-0 py-4"
            description={problemMessage(tc, today.error)}
            onRetry={() => void today.refetch()}
          />
        )}
      </CardContent>
    </Card>
  )
}

const flagStatus: Record<AttendanceEventFlag, Status> = {
  outside_location: 'warning',
  low_accuracy: 'warning',
  no_location: 'neutral',
  offline: 'info',
}

interface ContentProps {
  today: AttendanceToday
  receivedAt: number
  className?: string
}

function TodayCardContent({ today, receivedAt, className }: ContentProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const ids = { title: useId(), status: useId(), offline: useId(), events: useId() }
  const online = useOnlineStatus()
  const permission = useGeolocationPermission()
  const [note, setNote] = useState('')
  const [noteOpen, setNoteOpen] = useState(false)
  const [mapOpen, setMapOpen] = useState(false)
  const clock = useClock({ today, note, onNoteSent: () => setNote('') })
  // The nearest work location is shown before sending (the API decides it again on receipt).
  const locations = useListWorkLocations({ limit: 100 })
  const areas = useMemo(
    () =>
      (locations.data?.data ?? []).map((location) => ({
        id: location.id,
        name: location.name,
        latitude: location.latitude,
        longitude: location.longitude,
        radiusM: location.radiusM,
      })),
    [locations.data],
  )

  const kind = today.state === 'clocked_in' ? 'out' : 'in'
  const fix = clock.position
  const nearest = fix.status === 'success' ? nearestArea(fix, areas) : undefined
  const lastOut = [...today.events].reverse().find((event) => event.kind === 'out')
  const time = (iso: string) => formatTime(iso, language, today.timezone)
  const located = today.events.filter((event) => event.location !== null)
  const lastLocated = located[located.length - 1]

  const scheduleLine = (() => {
    if (today.holiday) return t('today.holiday', { name: today.holiday.name })
    const day = today.schedule?.day
    if (!day?.working) return t('today.notWorkingDay')
    if (day.start && day.end) {
      return t('today.schedule', { start: shortTime(day.start), end: shortTime(day.end) })
    }
    return t('today.flexibleSchedule', { hours: dayTimes(t, day) })
  })()
  const stateLine =
    today.state === 'clocked_in' && today.openEvent
      ? t('today.clockedIn', { time: time(today.openEvent.occurredAt) })
      : today.state === 'clocked_out' && lastOut
        ? t('today.clockedOut', { time: time(lastOut.occurredAt) })
        : t('today.notClockedIn')
  const StateIcon =
    today.state === 'clocked_in'
      ? CircleCheckIcon
      : today.state === 'clocked_out'
        ? LogOutIcon
        : CircleDashedIcon

  const gpsStatus = (() => {
    if (fix.status === 'locating') return t('today.gps.locating')
    if (fix.status === 'success') {
      const accuracy = t('today.gps.accuracy', { meters: Math.round(fix.accuracyM) })
      const place = fixPlace(t, nearest, language)
      return place ? `${accuracy} · ${place}` : accuracy
    }
    if (fix.status === 'error') {
      return clock.sentWithout
        ? t('today.gps.sentWithout', { reason: t(`today.gps.errors.${fix.reason}`) })
        : t(`today.gps.errors.${fix.reason}`)
    }
    if (permission === 'denied') return t('today.gps.blocked')
    return t('today.gps.idle')
  })()
  const helpReason =
    fix.status === 'error' ? fix.reason : permission === 'denied' ? 'denied' : undefined

  const circles = useMemo<MapCircle[]>(
    () =>
      areas.map((area) => ({
        id: area.id,
        latitude: area.latitude,
        longitude: area.longitude,
        radiusM: area.radiusM,
        label: area.name,
      })),
    [areas],
  )

  return (
    <Card role="region" className={className} aria-labelledby={ids.title}>
      <CardContent className="grid gap-4">
        <TodayHeader today={today} receivedAt={receivedAt} titleId={ids.title} />

        <div className="grid gap-1.5 text-sm">
          <p className="flex items-start gap-2">
            {today.holiday || !today.schedule?.day.working ? (
              <CalendarOffIcon
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            ) : (
              <CalendarClockIcon
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            )}
            <span>{scheduleLine}</span>
          </p>
          <p className="flex items-start gap-2 font-medium">
            <StateIcon
              className={cn(
                'mt-0.5 size-4 shrink-0',
                today.state === 'clocked_in' ? 'text-success' : 'text-muted-foreground',
              )}
              aria-hidden="true"
            />
            <span>{stateLine}</span>
          </p>
        </div>

        {!today.expectedToWork && (
          <p className="flex items-start gap-2 rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
            <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('today.dayOffNotice')}
          </p>
        )}
        {clock.notice && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning"
          >
            <ClockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {clock.notice}
          </p>
        )}
        {!online && (
          <p
            id={ids.offline}
            className="flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning"
          >
            <WifiOffIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('today.offline')}
          </p>
        )}

        <div className="grid gap-2">
          <ClockButton
            kind={kind}
            phase={clock.phase}
            disabled={!online}
            describedBy={online ? ids.status : ids.offline}
            onClick={() => clock.start(kind)}
          />
          <p
            id={ids.status}
            aria-live="polite"
            className={cn(
              'flex items-start gap-2 text-sm',
              fix.status === 'error' || permission === 'denied'
                ? 'font-medium text-warning'
                : 'text-muted-foreground',
            )}
          >
            {fix.status === 'error' || permission === 'denied' ? (
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            ) : (
              <LocateFixedIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            )}
            <span className="tabular-nums">{gpsStatus}</span>
          </p>
          <div className="flex flex-wrap items-center gap-x-4">
            {helpReason && <LocationHelpButton onClick={() => clock.openHelp(helpReason)} />}
            <Button
              type="button"
              variant="link"
              className="h-11 px-0 lg:h-9 lg:px-0"
              onClick={() => setNoteOpen(true)}
            >
              <PencilLineIcon aria-hidden="true" />
              {note ? t('today.editNote') : t('today.addNote')}
            </Button>
          </div>
          {note && (
            <p className="text-sm text-pretty break-words text-muted-foreground">
              {t('today.pendingNote', { note })}
            </p>
          )}
        </div>

        {today.events.length > 0 && (
          <section aria-labelledby={ids.events} className="grid gap-2">
            <h3 id={ids.events} className="text-sm font-semibold">
              {t('today.events')}
            </h3>
            <ol className="divide-y overflow-hidden rounded-xl border">
              {today.events.map((event) => (
                <EventRow key={event.id} event={event} timeZone={today.timezone} />
              ))}
            </ol>
            {lastLocated?.location && (
              <div className="grid gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="justify-self-start"
                  aria-expanded={mapOpen}
                  onClick={() => setMapOpen((open) => !open)}
                >
                  <MapIcon aria-hidden="true" />
                  {mapOpen ? t('today.hideMap') : t('today.showMap')}
                </Button>
                {mapOpen && (
                  <LocationMap
                    label={t('today.map')}
                    value={{
                      latitude: lastLocated.location.latitude,
                      longitude: lastLocated.location.longitude,
                      radiusM: Math.max(lastLocated.location.accuracyM ?? 10, 10),
                    }}
                    circles={circles}
                  />
                )}
              </div>
            )}
          </section>
        )}
      </CardContent>

      <ConsentSheet
        open={clock.sheet?.kind === 'consent'}
        onOpenChange={(open) => {
          if (!open) clock.closeSheet()
        }}
        retentionDays={today.policy.locationRetentionDays}
        pending={clock.consentPending}
        onAccept={() => void clock.acceptConsent()}
      />
      <LowAccuracySheet
        open={clock.sheet?.kind === 'lowAccuracy'}
        onOpenChange={(open) => {
          if (!open) clock.closeSheet()
        }}
        accuracyM={clock.sheet?.kind === 'lowAccuracy' ? clock.sheet.accuracyM : 0}
        thresholdM={today.policy.accuracyThresholdM}
        onRetry={clock.retry}
        onSendAnyway={clock.sendAnyway}
      />
      <LocationHelpSheet
        open={clock.sheet?.kind === 'help'}
        onOpenChange={(open) => {
          if (!open) clock.closeSheet()
        }}
        reason={clock.sheet?.kind === 'help' ? clock.sheet.reason : 'denied'}
        requireLocation={today.policy.requireLocation}
        onRetry={clock.retry}
      />
      <NoteSheet
        open={noteOpen}
        onOpenChange={setNoteOpen}
        required={false}
        initialNote={note}
        onSubmit={(text) => {
          setNote(text)
          setNoteOpen(false)
        }}
      />
      <NoteSheet
        open={clock.sheet?.kind === 'noteRequired'}
        onOpenChange={(open) => {
          if (!open) clock.closeSheet()
        }}
        required
        flagsLabel={
          clock.sheet?.kind === 'noteRequired'
            ? clock.sheet.flags.map((flag) => t(`flags.${flag}`)).join(', ')
            : undefined
        }
        initialNote={note}
        pending={clock.phase === 'sending'}
        onSubmit={clock.sendWithNote}
      />
    </Card>
  )
}

interface TodayHeaderProps {
  today: AttendanceToday
  receivedAt: number
  titleId: string
}

/** "Hari ini", the date and the server's time (ticking), with the zone when it is not the device's. */
function TodayHeader({ today, receivedAt, titleId }: TodayHeaderProps) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const now = useServerNow(serverOffsetMs(today.serverTime, receivedAt))
  const zone =
    deviceTimeZone() === today.timezone ? undefined : tc(`timezonesShort.${today.timezone}`)
  const clock = formatTime(now, language, today.timezone)
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 id={titleId} className="text-base font-semibold">
          {t('today.title')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {formatToday(now, language, today.timezone)}
        </p>
      </div>
      <p className="shrink-0 text-right">
        <span className="sr-only">{t('today.serverTime')} </span>
        <time
          dateTime={now.toISOString()}
          className="text-2xl font-semibold tracking-tight tabular-nums"
        >
          {clock}
        </time>
        {zone && <span className="ml-1 text-sm text-muted-foreground">{zone}</span>}
      </p>
    </div>
  )
}

/** One event of the day: time, in or out, the place in words, flag badges and the note. */
function EventRow({ event, timeZone }: { event: AttendanceEvent; timeZone: string }) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const Icon = event.kind === 'in' ? LogInIcon : LogOutIcon
  const place = eventPlace(t, event, language)
  return (
    <li className="flex items-start gap-3 px-3 py-2.5">
      <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">
          <span className="tabular-nums">{formatTime(event.occurredAt, language, timeZone)}</span> ·{' '}
          {t(`kinds.${event.kind}`)}
        </p>
        {place && <p className="text-sm text-pretty text-muted-foreground">{place}</p>}
        {event.location?.accuracyM != null && (
          <p className="text-xs text-muted-foreground tabular-nums">
            {t('today.gps.accuracy', { meters: event.location.accuracyM })}
          </p>
        )}
        {event.flags.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {event.flags.map((flag) => (
              <StatusBadge key={flag} status={flagStatus[flag]}>
                {t(`flags.${flag}`)}
              </StatusBadge>
            ))}
          </div>
        )}
        {event.note && (
          <p className="mt-1.5 text-sm text-pretty break-words">
            {t('today.eventNote', { note: event.note })}
          </p>
        )}
      </div>
    </li>
  )
}
