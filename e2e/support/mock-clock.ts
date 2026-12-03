import type {
  AcceptAttendanceConsentRequest,
  AttendanceEvent,
  AttendanceEventFlag,
  AttendanceEventResult,
  AttendanceToday,
  CreateAttendanceEventRequest,
  Employee,
  ScheduleWeek,
} from '../../src/api/generated/model'
import { problem } from '../../src/test/fixtures'
import { eventFixture, policyFixture } from '../../src/test/fixtures/attendance'
import type { MockApi, MockRequest, MockResponse } from './api'
import { problemResponse } from './api'

/** The consent text version the mock API asks for (ATT-04). */
export const CONSENT_VERSION = 1

/** A clock event request as the page sent it, with its `Idempotency-Key`. */
export interface ClockRequest {
  key: string | undefined
  body: CreateAttendanceEventRequest
}

function todayIn(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date())
}

function isoWeekday(date: string): keyof ScheduleWeek {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return String(day === 0 ? 7 : day) as keyof ScheduleWeek
}

/** Metres between two points (haversine), as the API computes the nearest location. */
function distanceM(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2
  return Math.round(2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h))))
}

/**
 * The signed-in member's active employment in the request's company (`X-Company-Id`), or the
 * problem the API answers: 401, a tenant 403, or `403 NOT_AN_EMPLOYEE`.
 */
export function signedInEmployee(
  api: MockApi,
  request: MockRequest,
): { companyId: string; employee: Employee } | MockResponse {
  if (!api.me) return problemResponse(401, 'UNAUTHENTICATED')
  const companyId = request.request.headers()['x-company-id']
  if (!companyId) return problemResponse(403, 'TENANT_REQUIRED')
  const membership = api.me.companies.find((company) => company.id === companyId)
  if (!membership) return problemResponse(403, 'TENANT_FORBIDDEN')
  const email = api.me.user.email
  const employee = (api.employees.get(companyId) ?? []).find(
    (candidate) => candidate.status === 'active' && candidate.person.email === email,
  )
  if (!employee || !membership.roles.includes('employee')) {
    return problemResponse(403, 'NOT_AN_EMPLOYEE')
  }
  return { companyId, employee }
}

/**
 * Clock in and out (ATT-04) for the signed-in employee of the active company: the Today state,
 * consent, and clock events with idempotency, nearest location, flags and the policy checks.
 * Members without an employment get `403 NOT_AN_EMPLOYEE`, as from the API.
 */
export function registerClock(api: MockApi): void {
  const employeeOf = (request: MockRequest) => signedInEmployee(api, request)
  const policyOf = (companyId: string) => api.attendancePolicies.get(companyId) ?? policyFixture()

  const todayOf = (companyId: string, employee: Employee): AttendanceToday => {
    const timezone = employee.workLocation
      ? ((api.workLocations.get(companyId) ?? []).find(
          (location) => location.id === employee.workLocationId,
        )?.timezone ?? 'Asia/Jakarta')
      : 'Asia/Jakarta'
    const events = api.clockEvents.filter((event) => event.employeeId === employee.id)
    const last = events[events.length - 1]
    const localDate = last?.kind === 'in' ? last.event.localDate : todayIn(timezone)
    const assignment = (api.employeeSchedules.get(companyId) ?? []).find(
      (candidate) =>
        candidate.employee.id === employee.id &&
        candidate.effectiveFrom <= localDate &&
        (candidate.effectiveTo === null || candidate.effectiveTo >= localDate),
    )
    const schedules = api.schedules.get(companyId) ?? []
    const schedule = assignment
      ? schedules.find((candidate) => candidate.id === assignment.schedule.id)
      : schedules.find((candidate) => candidate.isDefault)
    const day = schedule?.days[isoWeekday(localDate)]
    const exclusions = api.holidays.exclusions.get(companyId) ?? new Map()
    const holiday = [
      ...api.holidays.group.filter((row) => !exclusions.has(row.id)),
      ...(api.holidays.company.get(companyId) ?? []),
    ].find((row) => !row.archivedAt && row.date === localDate)
    const policy = policyOf(companyId)
    const todays = events.filter((event) => event.event.localDate === localDate)
    const leave = api.attendanceLeave.get(`${employee.id}:${localDate}`)
    return {
      serverTime: new Date().toISOString(),
      localDate,
      timezone,
      schedule:
        schedule && day
          ? {
              id: schedule.id,
              code: schedule.code,
              name: schedule.name,
              type: schedule.type,
              source: assignment ? 'assignment' : 'default',
              day,
            }
          : null,
      holiday: holiday
        ? { id: holiday.id, name: holiday.name, type: holiday.type, scope: holiday.scope }
        : null,
      expectedToWork: Boolean(day?.working) && !holiday && leave?.portion !== 'full',
      leave: leave ?? null,
      state:
        last?.kind === 'in' ? 'clocked_in' : todays.length > 0 ? 'clocked_out' : 'not_clocked_in',
      openEvent: last?.kind === 'in' ? last.event : null,
      events: todays.map((event) => event.event),
      policy: {
        requireLocation: policy.requireLocation,
        accuracyThresholdM: policy.accuracyThresholdM,
        noteRequiredWhenFlagged: policy.noteRequiredWhenFlagged,
        locationMode: policy.locationMode,
        locationRetentionDays: policy.locationRetentionDays,
        allowOffline: policy.allowOffline,
        offlineMaxAgeHours: policy.offlineMaxAgeHours,
      },
      consent: {
        required: !api.attendanceConsents.has(employee.id),
        version: CONSENT_VERSION,
      },
      incompleteDays: api.incompleteDays
        .filter((date) => !api.hrClockOuts.has(`${employee.id}:${date}`))
        .filter((date) => api.correctionDays().get(`${employee.id}:${date}`)?.status !== 'approved')
        .map((date) => ({ date })),
    }
  }

  api.on('GET', '/api/v1/me/attendance/today', (request) => {
    const found = employeeOf(request)
    if (!('employee' in found)) return found
    return { json: todayOf(found.companyId, found.employee) satisfies AttendanceToday }
  })

  api.on('POST', '/api/v1/attendance/consent', (request) => {
    const found = employeeOf(request)
    if (!('employee' in found)) return found
    const { version } = request.body as AcceptAttendanceConsentRequest
    if (version !== CONSENT_VERSION) {
      return {
        status: 422,
        json: {
          ...problem(422, 'CONSENT_VERSION_INVALID'),
          errors: [{ path: 'version', code: 'CONSENT_VERSION_INVALID', message: 'invalid' }],
        },
      }
    }
    api.attendanceConsents.add(found.employee.id)
    return { status: 204 }
  })

  api.on('POST', '/api/v1/attendance/events', (request) => {
    const found = employeeOf(request)
    if (!('employee' in found)) return found
    const { companyId, employee } = found
    const key = request.request.headers()['idempotency-key']
    const body = request.body as CreateAttendanceEventRequest
    api.clockRequests.push({ key, body })
    if (!key) return problemResponse(422, 'IDEMPOTENCY_KEY_REQUIRED')
    const custom = api.clockResponder?.(body)
    if (custom) return custom
    const stored = api.clockEvents.find(
      (candidate) => candidate.employeeId === employee.id && candidate.key === key,
    )
    if (stored) {
      return JSON.stringify(stored.body) === JSON.stringify(body)
        ? { json: { event: stored.event, today: todayOf(companyId, employee) } }
        : problemResponse(409, 'IDEMPOTENCY_KEY_REUSED')
    }
    if (!api.attendanceConsents.has(employee.id)) return problemResponse(409, 'CONSENT_REQUIRED')
    const today = todayOf(companyId, employee)
    if (body.kind === 'in' && today.state === 'clocked_in') {
      return problemResponse(409, 'ALREADY_CLOCKED_IN')
    }
    if (body.kind === 'out' && today.state !== 'clocked_in') {
      return problemResponse(409, 'NOT_CLOCKED_IN')
    }
    const policy = policyOf(companyId)
    const offline = body.source === 'offline'
    if (offline && !policy.allowOffline) return problemResponse(422, 'OFFLINE_NOT_ALLOWED')
    if (!body.location && policy.requireLocation) {
      return {
        status: 422,
        json: {
          ...problem(422, 'LOCATION_REQUIRED'),
          errors: [{ path: 'location', code: 'LOCATION_REQUIRED', message: 'required' }],
        },
      }
    }
    const location = body.location
    const nearest = location
      ? (api.workLocations.get(companyId) ?? [])
          .filter((candidate) => !candidate.archivedAt)
          .map((candidate) => ({ candidate, distance: distanceM(location, candidate) }))
          .sort((a, b) => a.distance - b.distance)[0]
      : undefined
    const within = nearest ? nearest.distance <= nearest.candidate.radiusM : null
    const flags: AttendanceEventFlag[] = []
    if (!location) flags.push('no_location')
    if (
      nearest &&
      within === false &&
      policy.locationMode === 'flag' &&
      policy.flaggedArrangements.includes(employee.workArrangement)
    ) {
      flags.push('outside_location')
    }
    if (location && location.accuracyM > policy.accuracyThresholdM) flags.push('low_accuracy')
    if (offline) flags.push('offline')
    // NOTE_REQUIRED does not apply to offline events (ATT-06).
    if (flags.length > 0 && policy.noteRequiredWhenFlagged && !body.note && !offline) {
      return {
        status: 422,
        json: {
          ...problem(422, 'NOTE_REQUIRED'),
          errors: [{ path: 'note', code: 'NOTE_REQUIRED', message: flags.join(', ') }],
          flags,
        },
      }
    }
    const now = new Date().toISOString()
    // Offline events happened at the device time, corrected by the clock offset (ATT-06).
    const occurredAt = offline
      ? new Date(Date.parse(body.deviceTime) + (body.clockOffsetMs ?? 0)).toISOString()
      : now
    const event = eventFixture({
      id: `01938000-0000-7000-8000-${String(Date.now()).slice(-12).padStart(12, '0')}`,
      kind: body.kind,
      occurredAt,
      source: offline ? 'offline' : 'online',
      deviceTime: body.deviceTime,
      localDate:
        body.kind === 'out' && today.openEvent ? today.openEvent.localDate : today.localDate,
      timezone: today.timezone,
      location: location
        ? {
            latitude: location.latitude,
            longitude: location.longitude,
            accuracyM: Math.round(location.accuracyM),
          }
        : null,
      nearestLocation: nearest
        ? { id: nearest.candidate.id, code: nearest.candidate.code, name: nearest.candidate.name }
        : null,
      distanceM: nearest?.distance ?? null,
      withinLocation: within,
      flags,
      note: body.note ?? null,
      createdAt: now,
    } satisfies Partial<AttendanceEvent> & Pick<AttendanceEvent, 'id' | 'kind' | 'occurredAt'>)
    api.clockEvents.push({ employeeId: employee.id, key, body, kind: body.kind, event })
    return {
      status: 201,
      json: { event, today: todayOf(companyId, employee) } satisfies AttendanceEventResult,
    }
  })
}
