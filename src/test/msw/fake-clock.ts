import { HttpResponse, http } from 'msw'
import type {
  AcceptAttendanceConsentRequest,
  AttendanceEvent,
  AttendanceEventFlag,
  AttendanceEventResult,
  AttendanceToday,
  CreateAttendanceEventRequest,
  WorkLocationList,
} from '@/api/generated/model'
import { nearestArea } from '@/modules/attendance/geo'
import { ids, problem } from '@/test/fixtures'
import { eventFixture, todayFixture } from '@/test/fixtures/attendance'
import { workLocationFixtures } from '@/test/fixtures/work-locations'
import { server } from './server'

export interface SentEvent {
  key: string | null
  body: CreateAttendanceEventRequest
}

/** A problem+json response with extension members (`opensAt`, `flags`). */
export function clockProblem(status: number, code: string, extra: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { ...problem(status, code), ...extra },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

interface FakeClockOptions {
  today?: Partial<AttendanceToday>
  /** Answers a clock event instead of the fake, for example with an error. */
  respond?: (sent: SentEvent) => Response | undefined
}

/**
 * A small in-memory version of the ATT-04 endpoints for a DF employee: the Today state, consent
 * and clock events (nearest location, flags, NOTE_REQUIRED), plus DF's work locations.
 */
export function fakeClockApi({ today, respond }: FakeClockOptions = {}) {
  const locations = workLocationFixtures().get(ids.df) ?? []
  const state = {
    today: todayFixture(today),
    consents: [] as AcceptAttendanceConsentRequest[],
    sent: [] as SentEvent[],
  }
  server.use(
    http.get('/api/v1/me/attendance/today', () =>
      HttpResponse.json<AttendanceToday>({ ...state.today, serverTime: new Date().toISOString() }),
    ),
    http.get('/api/v1/work-locations', () =>
      HttpResponse.json<WorkLocationList>({ data: locations, nextCursor: null }),
    ),
    http.post('/api/v1/attendance/consent', async ({ request }) => {
      state.consents.push((await request.json()) as AcceptAttendanceConsentRequest)
      state.today = { ...state.today, consent: { ...state.today.consent, required: false } }
      return new HttpResponse(null, { status: 204 })
    }),
    http.post('/api/v1/attendance/events', async ({ request }) => {
      const sent: SentEvent = {
        key: request.headers.get('Idempotency-Key'),
        body: (await request.json()) as CreateAttendanceEventRequest,
      }
      state.sent.push(sent)
      const custom = respond?.(sent)
      if (custom) return custom
      if (state.today.consent.required) return clockProblem(409, 'CONSENT_REQUIRED')
      const { body } = sent
      const nearest = body.location ? nearestArea(body.location, locations) : undefined
      const flags: AttendanceEventFlag[] = []
      if (!body.location) flags.push('no_location')
      else {
        if (nearest && !nearest.within) flags.push('outside_location')
        if (body.location.accuracyM > state.today.policy.accuracyThresholdM) {
          flags.push('low_accuracy')
        }
      }
      if (
        flags.length > 0 &&
        state.today.policy.noteRequiredWhenFlagged &&
        !body.note &&
        body.source !== 'offline'
      ) {
        return clockProblem(422, 'NOTE_REQUIRED', {
          errors: [{ path: 'note', code: 'NOTE_REQUIRED', message: flags.join(', ') }],
          flags,
        })
      }
      const offline = body.source === 'offline'
      if (offline) flags.push('offline')
      const event: AttendanceEvent = eventFixture({
        id: `01938000-0000-7000-8000-0000000070${String(state.sent.length).padStart(2, '0')}`,
        kind: body.kind,
        source: offline ? 'offline' : 'online',
        // Offline events happened at the device time, corrected by the clock offset (ATT-06).
        occurredAt: offline
          ? new Date(Date.parse(body.deviceTime) + (body.clockOffsetMs ?? 0)).toISOString()
          : new Date().toISOString(),
        location: body.location,
        nearestLocation: nearest
          ? { id: nearest.area.id, code: nearest.area.code, name: nearest.area.name }
          : null,
        distanceM: nearest?.distanceM ?? null,
        withinLocation: nearest?.within ?? null,
        flags,
        note: body.note ?? null,
      })
      state.today = {
        ...state.today,
        state: body.kind === 'in' ? 'clocked_in' : 'clocked_out',
        openEvent: body.kind === 'in' ? event : null,
        events: [...state.today.events, event],
      }
      return HttpResponse.json<AttendanceEventResult>(
        { event, today: state.today },
        { status: 201 },
      )
    }),
  )
  return state
}
