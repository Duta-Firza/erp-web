import { Link } from '@tanstack/react-router'
import {
  CalendarClockIcon,
  CalendarOffIcon,
  CalendarXIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  ClockIcon,
  CloudOffIcon,
  CloudUploadIcon,
  InfoIcon,
  LoaderCircleIcon,
  LocateFixedIcon,
  LogOutIcon,
  MapIcon,
  PencilLineIcon,
  PlaneIcon,
  TriangleAlertIcon,
  WifiOffIcon,
} from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetMyAttendanceToday } from '@/api/generated/endpoints/attendance/attendance'
import { useListWorkLocations } from '@/api/generated/endpoints/work-locations/work-locations'
import type { AttendanceToday } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { codeMessage, problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { ClockButton } from '@/components/clock-button'
import { ErrorState } from '@/components/error-state'
import { LocationMap, type MapCircle } from '@/components/map'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useGeolocationPermission } from '@/lib/use-current-position'
import { useOnlineStatus } from '@/lib/use-online-status'
import { cn } from '@/lib/utils'
import { useCan } from '@/modules/iam/permissions'
import { useMe } from '@/modules/iam/session'
import { formatDay } from '@/modules/people/dates'
import { localParts } from '../corrections/correction-parts'
import { deviceTimeZone, formatTime, formatToday, shortTime } from '../dates'
import { nearestArea } from '../geo'
import { dismissRejected, storeClockOffset, useOfflineQueue } from '../offline/offline-queue'
import { combineToday, correctedTime } from '../offline/queue'
import type { QueuedClockEvent } from '../offline/queue-store'
import { dayTimes, formatDuration, halfDayMidpoint } from '../schedules/schedule-format'
import {
  ConsentSheet,
  LocationHelpButton,
  LocationHelpSheet,
  LowAccuracySheet,
  NoteSheet,
} from './clock-sheets'
import { ClockEventRow, GeocodingAttribution } from './event-row'
import { fixPlace } from './place'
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
            compact
            className="border-0 py-4"
            description={problemMessage(tc, today.error)}
            onRetry={() => void today.refetch()}
          />
        )}
      </CardContent>
    </Card>
  )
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
  const me = useMe()
  const company = useActiveCompany()
  const can = useCan()
  // ATT-12: incomplete days and refused offline events link to the correction form.
  const corrects = Boolean(company && can('attendance.correction.create', company.id))
  const userId = me?.user.id ?? ''
  const companyId = company?.id ?? ''
  const clock = useClock({ today, userId, companyId, note, onNoteSent: () => setNote('') })
  const queue = useOfflineQueue(userId, companyId)
  // The server's state with the events still waiting on the device (ATT-06).
  const combined = combineToday(today, queue.queued)
  const canQueue = today.policy.allowOffline
  // Offline events carry the last known offset between the server and device clocks.
  useEffect(() => {
    storeClockOffset(serverOffsetMs(today.serverTime, receivedAt))
  }, [today.serverTime, receivedAt])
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

  const kind = combined.state === 'clocked_in' ? 'out' : 'in'
  const fix = clock.position
  const nearest = fix.status === 'success' ? nearestArea(fix, areas) : undefined
  const lastOut = [...combined.events].reverse().find((event) => event.kind === 'out')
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
    combined.state === 'clocked_in' && combined.openEvent
      ? t('today.clockedIn', { time: time(combined.openEvent.occurredAt) })
      : combined.state === 'clocked_out' && lastOut
        ? t('today.clockedOut', { time: time(lastOut.occurredAt) })
        : t('today.notClockedIn')
  const StateIcon =
    combined.state === 'clocked_in'
      ? CircleCheckIcon
      : combined.state === 'clocked_out'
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
        <TodayLeaveNotice today={today} />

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
                combined.state === 'clocked_in' ? 'text-success' : 'text-muted-foreground',
              )}
              aria-hidden="true"
            />
            <span>{stateLine}</span>
          </p>
        </div>

        {!today.expectedToWork && today.leave?.portion !== 'full' && (
          <p className="flex items-start gap-2 rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
            <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('today.dayOffNotice')}
          </p>
        )}
        {today.incompleteDays.length > 0 && company && (
          <ul aria-label={t('today.incompleteLabel')} className="grid gap-2">
            {today.incompleteDays.map(({ date }) => (
              <li key={date}>
                {corrects ? (
                  <Link
                    to="/$company/attendance/corrections/new"
                    params={{ company: company.code.toLowerCase() }}
                    search={{ date }}
                    className="flex min-h-11 items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <CalendarXIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    {t('today.incompleteCorrect', { date: formatDay(date, language) })}
                  </Link>
                ) : (
                  <Link
                    to="/$company/attendance"
                    params={{ company: company.code.toLowerCase() }}
                    search={{ month: date.slice(0, 7), day: date }}
                    className="flex min-h-11 items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <CalendarXIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    {t('today.incomplete', { date: formatDay(date, language) })}
                  </Link>
                )}
              </li>
            ))}
          </ul>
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
            {canQueue ? t('today.offlineQueue') : t('today.offline')}
          </p>
        )}
        {queue.progress && (
          <p aria-live="polite" className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircleIcon className="size-4 shrink-0 animate-spin" aria-hidden="true" />
            {t('offline.sending', { done: queue.progress.done, total: queue.progress.total })}
          </p>
        )}
        {queue.rejected.length > 0 && (
          <RejectedNotice
            entries={queue.rejected}
            timeZone={today.timezone}
            correctIn={corrects && company ? company.code.toLowerCase() : undefined}
            onDismiss={() => void dismissRejected(userId, companyId)}
          />
        )}

        <div className="grid gap-2">
          <ClockButton
            kind={kind}
            phase={clock.phase}
            disabled={!online && !canQueue}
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

        {combined.events.length > 0 && (
          <section aria-labelledby={ids.events} className="grid gap-2">
            <h3 id={ids.events} className="text-sm font-semibold">
              {t('today.events')}
            </h3>
            <ol className="divide-y overflow-hidden rounded-xl border">
              {combined.events.map((event) => (
                <ClockEventRow
                  key={event.id}
                  event={event}
                  timeZone={today.timezone}
                  badges={
                    combined.pendingKeys.has(event.id) ? (
                      <StatusBadge status="neutral" icon={CloudUploadIcon}>
                        {t('offline.pending')}
                      </StatusBadge>
                    ) : undefined
                  }
                />
              ))}
            </ol>
            <GeocodingAttribution events={combined.events} />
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

/**
 * Today's approved leave under the date (ATT-13): "Hari ini Anda cuti (Cuti tahunan)" on a full
 * day, or for half a day the portion and the moved start or end (the midpoint of a fixed day, half
 * the required time of a flexible one). The clock stays available either way.
 */
function TodayLeaveNotice({ today }: { today: AttendanceToday }) {
  const { t } = useTranslation('attendance')
  const leave = today.leave
  if (!leave) return null
  const portion = t(`days.leave.portions.${leave.portion}`)
  const day = today.schedule?.day
  const line = (() => {
    if (leave.portion === 'full') return t('today.leave.full', { type: leave.leaveTypeName })
    if (day?.working && day.start && day.end) {
      const time = shortTime(halfDayMidpoint(day.start, day.end))
      return leave.portion === 'first_half'
        ? t('today.leave.halfStart', { portion, time })
        : t('today.leave.halfEnd', { portion, time })
    }
    if (day?.working && day.requiredMinutes) {
      const duration = formatDuration(t, Math.floor(day.requiredMinutes / 2))
      return t('today.leave.halfFlexible', { portion, duration })
    }
    return t('today.leave.half', { portion })
  })()
  return (
    <div className="flex items-start gap-2 rounded-lg bg-info/12 px-3 py-2.5 text-sm text-info">
      <PlaneIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="grid min-w-0 gap-0.5">
        <p className="font-medium text-pretty">{line}</p>
        {leave.portion !== 'full' && <p className="text-pretty">{leave.leaveTypeName}</p>}
      </div>
    </div>
  )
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

interface RejectedNoticeProps {
  entries: readonly QueuedClockEvent[]
  timeZone: string
  onDismiss: () => void
  /** The company code when the employee may ask for a correction (ATT-12). */
  correctIn?: string
}

/** "Ajukan koreksi" for a refused offline event: the form opens on its day with it prefilled. */
function RejectedCorrectionLink({
  entry,
  timeZone,
  code,
}: {
  entry: QueuedClockEvent
  timeZone: string
  code: string
}) {
  const { t } = useTranslation('attendance')
  const { date, time } = localParts(new Date(correctedTime(entry)), timeZone)
  return (
    <Link
      to="/$company/attendance/corrections/new"
      params={{ company: code }}
      search={{ date, add: entry.kind, time }}
      className="flex min-h-11 items-center font-medium text-destructive underline underline-offset-4 lg:min-h-0"
    >
      {t('offline.correct')}
    </Link>
  )
}

/** "Tidak terkirim": offline events the server refused (or too old), until the employee closes it. */
function RejectedNotice({ entries, timeZone, onDismiss, correctIn }: RejectedNoticeProps) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="grid gap-2 rounded-lg border border-destructive/40 bg-destructive/12 px-3 py-2.5"
    >
      <h3 id={headingId} className="flex items-center gap-2 text-sm font-semibold text-destructive">
        <CloudOffIcon className="size-4 shrink-0" aria-hidden="true" />
        {t('offline.rejectedTitle', { count: entries.length })}
      </h3>
      <ul className="grid gap-1.5 text-sm">
        {entries.map((entry) => (
          <li key={entry.key}>
            <span className="font-medium tabular-nums">
              {formatTime(new Date(correctedTime(entry)), language, timeZone)}
            </span>{' '}
            · {t(`kinds.${entry.kind}`)}: {codeMessage(tc, entry.lastError)}
            {correctIn && (
              <RejectedCorrectionLink entry={entry} timeZone={timeZone} code={correctIn} />
            )}
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-self-start"
        onClick={onDismiss}
      >
        {t('offline.dismiss')}
      </Button>
    </section>
  )
}
