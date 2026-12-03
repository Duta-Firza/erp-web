import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  createAttendanceEvent,
  getGetMyAttendanceTodayQueryKey,
  useAcceptAttendanceConsent,
} from '@/api/generated/endpoints/attendance/attendance'
import type {
  AttendanceEvent,
  AttendanceEventFlag,
  AttendanceToday,
  ClockEventKind,
  CreateAttendanceEventRequest,
} from '@/api/generated/model'
import { AttendanceEventFlag as Flags } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import {
  type PositionErrorReason,
  type PositionResult,
  useCurrentPosition,
} from '@/lib/use-current-position'
import { uuidv7 } from '@/lib/uuid'
import { formatTime } from '../dates'
import { roundCoordinate } from '../geo'
import { enqueueClockEvent, runQueueSync, storedClockOffset } from '../offline/offline-queue'
import { clockQueueStore } from '../offline/queue-store'
import { eventPlace } from './place'

/** A sheet the clock flow is waiting on. */
export type ClockSheet =
  | { kind: 'consent' }
  | { kind: 'lowAccuracy'; accuracyM: number }
  | { kind: 'help'; reason: PositionErrorReason }
  | { kind: 'noteRequired'; flags: AttendanceEventFlag[] }

export type ClockPhase = 'idle' | 'locating' | 'sending'

/** One clock event on its way: its body and key are kept for a resend (`NOTE_REQUIRED`). */
interface Attempt {
  key: string
  body: CreateAttendanceEventRequest
}

/** A body member of a problem document, for example `opensAt` or `flags`. */
function problemMember(error: unknown, member: string): unknown {
  if (!isApiProblem(error) || typeof error.body !== 'object' || error.body === null)
    return undefined
  return Reflect.get(error.body, member)
}

function flagsOf(error: unknown): AttendanceEventFlag[] {
  const value = problemMember(error, 'flags')
  const known: readonly string[] = Object.values(Flags)
  return Array.isArray(value)
    ? value.filter((flag): flag is AttendanceEventFlag => known.includes(flag))
    : []
}

function locationOf(fix: Extract<PositionResult, { status: 'success' }>) {
  return {
    latitude: roundCoordinate(fix.latitude),
    longitude: roundCoordinate(fix.longitude),
    accuracyM: Math.round(fix.accuracyM),
  }
}

interface UseClockOptions {
  today: AttendanceToday
  /** Whose queue offline events go to (ATT-06). */
  userId: string
  companyId: string
  /** The note typed with "Tambah catatan", sent with the next event. */
  note: string
  /** The note was sent with an event. */
  onNoteSent: () => void
}

/**
 * The clock-in and clock-out flow of the Today card (ATT-04): consent before the first event,
 * a fresh high-accuracy position, the low-accuracy and location-help prompts, then the event with
 * an `Idempotency-Key`. A `NOTE_REQUIRED` answer asks for a note and sends the same request again
 * with the same key.
 */
export function useClock({ today, userId, companyId, note, onNoteSent }: UseClockOptions) {
  const { t, i18n } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const queryClient = useQueryClient()
  const position = useCurrentPosition()
  const consent = useAcceptAttendanceConsent()
  const [phase, setPhase] = useState<ClockPhase>('idle')
  const [sheet, setSheet] = useState<ClockSheet>()
  /** Something the employee must read, for example when clock-in opens. */
  const [notice, setNotice] = useState<string>()
  /** No position, but the event went without one (the company allows it). */
  const [sentWithout, setSentWithout] = useState<PositionErrorReason>()
  const kind = useRef<ClockEventKind>('in')
  const attempt = useRef<Attempt | undefined>(undefined)
  const todayKey = getGetMyAttendanceTodayQueryKey()

  const confirmation = (event: AttendanceEvent) =>
    t(event.kind === 'in' ? 'clock.recordedIn' : 'clock.recordedOut', {
      time: formatTime(event.occurredAt, language, event.timezone),
      place: eventPlace(t, event, language),
    })

  /** Keeps the event on the device until the page can send it (ATT-06), with the same key. */
  const queueOffline = async (next: Attempt) => {
    attempt.current = undefined
    await enqueueClockEvent({
      key: next.key,
      userId,
      companyId,
      kind: next.body.kind,
      deviceTime: next.body.deviceTime,
      clockOffsetMs: storedClockOffset(),
      location: next.body.location,
      note: next.body.note ?? null,
      status: 'queued',
      attempts: 0,
      lastError: null,
      nextAttemptAt: 0,
    })
    if (next.body.note) onNoteSent()
    toast.success(t('offline.saved'))
  }

  const send = async (next: Attempt) => {
    attempt.current = next
    setPhase('sending')
    try {
      const result = await createAttendanceEvent(next.body, {
        headers: { 'Idempotency-Key': next.key },
      })
      queryClient.setQueryData(todayKey, result.today)
      attempt.current = undefined
      if (next.body.note) onNoteSent()
      toast.success(confirmation(result.event))
    } catch (error) {
      const code = isApiProblem(error) ? error.code : undefined
      if (code === 'NETWORK_ERROR' && today.policy.allowOffline) {
        // The request may or may not have arrived: the same key makes a replay harmless.
        await queueOffline(next)
      } else if (code === 'NOTE_REQUIRED') {
        // Kept: the same request goes again with the note and the same key.
        setSheet({ kind: 'noteRequired', flags: flagsOf(error) })
      } else if (code === 'CONSENT_REQUIRED') {
        setSheet({ kind: 'consent' })
      } else {
        attempt.current = undefined
        if (code === 'CLOCK_IN_TOO_EARLY') {
          const opensAt = problemMember(error, 'opensAt')
          setNotice(
            typeof opensAt === 'string'
              ? t('clock.tooEarly', { time: formatTime(opensAt, language, today.timezone) })
              : tc('errors.CLOCK_IN_TOO_EARLY'),
          )
        } else {
          toast.error(problemMessage(tc, error))
        }
        // The state may have changed elsewhere (another device, the employment).
        if (
          code === 'ALREADY_CLOCKED_IN' ||
          code === 'NOT_CLOCKED_IN' ||
          code === 'NOT_AN_EMPLOYEE' ||
          code === 'DAILY_EVENT_LIMIT'
        ) {
          void queryClient.invalidateQueries({ queryKey: todayKey })
        }
      }
    } finally {
      setPhase('idle')
    }
  }

  const sendNew = async (location: CreateAttendanceEventRequest['location']) => {
    const trimmed = note.trim()
    const next: Attempt = {
      key: uuidv7(),
      body: {
        kind: kind.current,
        location,
        deviceTime: new Date().toISOString(),
        ...(trimmed !== '' && { note: trimmed }),
      },
    }
    if (!navigator.onLine) {
      if (today.policy.allowOffline) await queueOffline(next)
      else toast.error(t('offline.notAllowed'))
      setPhase('idle')
      return
    }
    // Events still queued go first: the server checks the in/out order around each one.
    const queue = await clockQueueStore().list(userId, companyId)
    if (queue.some((entry) => entry.status === 'queued')) {
      setPhase('sending')
      await runQueueSync(userId, companyId, today.policy.offlineMaxAgeHours)
      const left = await clockQueueStore().list(userId, companyId)
      if (left.some((entry) => entry.status === 'queued') && today.policy.allowOffline) {
        await queueOffline(next)
        setPhase('idle')
        return
      }
      void queryClient.invalidateQueries({ queryKey: todayKey })
    }
    await send(next)
  }

  const locateAndSend = async () => {
    setSentWithout(undefined)
    setPhase('locating')
    const fix = await position.locate()
    if (fix.status === 'success') {
      if (fix.accuracyM > today.policy.accuracyThresholdM) {
        setPhase('idle')
        setSheet({ kind: 'lowAccuracy', accuracyM: fix.accuracyM })
        return
      }
      await sendNew(locationOf(fix))
      return
    }
    if (today.policy.requireLocation) {
      setPhase('idle')
      setSheet({ kind: 'help', reason: fix.reason })
      return
    }
    setSentWithout(fix.reason)
    await sendNew(null)
  }

  /** "Absen Masuk" or "Absen Pulang". */
  const start = (next: ClockEventKind) => {
    kind.current = next
    attempt.current = undefined
    setNotice(undefined)
    if (today.consent.required && !navigator.onLine) {
      // Consent is recorded by the server: the first clock-in needs a connection.
      toast.error(t('offline.consentNeedsNetwork'))
      return
    }
    if (today.consent.required) setSheet({ kind: 'consent' })
    else void locateAndSend()
  }

  const acceptConsent = async () => {
    try {
      await consent.mutateAsync({ data: { version: today.consent.version } })
      queryClient.setQueryData<AttendanceToday>(todayKey, (current) =>
        current ? { ...current, consent: { ...current.consent, required: false } } : current,
      )
      setSheet(undefined)
      // After CONSENT_REQUIRED the request goes again as it was; otherwise the flow goes on.
      if (attempt.current) await send(attempt.current)
      else await locateAndSend()
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
  }

  const sendAnyway = () => {
    const fix = position.state
    setSheet(undefined)
    if (fix.status === 'success') void sendNew(locationOf(fix))
  }

  const retry = () => {
    setSheet(undefined)
    void locateAndSend()
  }

  /** The note the company asked for: the same request and key, with the note. */
  const sendWithNote = (text: string) => {
    const current = attempt.current
    setSheet(undefined)
    if (current) void send({ ...current, body: { ...current.body, note: text } })
  }

  const closeSheet = () => {
    if (sheet?.kind === 'noteRequired') attempt.current = undefined
    setSheet(undefined)
  }

  return {
    phase,
    sheet,
    notice,
    sentWithout,
    position: position.state,
    consentPending: consent.isPending,
    start,
    acceptConsent,
    sendAnyway,
    retry,
    sendWithNote,
    closeSheet,
    openHelp: (reason: PositionErrorReason) => setSheet({ kind: 'help', reason }),
  }
}
