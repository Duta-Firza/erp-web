/*
 * Attendance days (ATT-07, ATT-08) for the MSW handlers and the Playwright API mock: a month of a
 * DF employee on "Reguler" (08:00–17:00) with present, late, absent and incomplete days, a holiday
 * on the 25th and an outside clock event with a note on the 2nd. Relative imports only.
 */
import type {
  AttendanceCorrectionChange,
  AttendanceCorrectionStatus,
  AttendanceDay,
  AttendanceDayDetail,
  AttendanceDayLeave,
  AttendanceDayStatus,
  AttendanceEvent,
  AttendanceMonth,
  AttendanceMonthSummary,
} from '../../api/generated/model'
import { eventFixture } from './attendance'

const officeDay = {
  working: true,
  start: '08:00',
  end: '17:00',
  requiredMinutes: null,
  latestStart: null,
}
const snapshot = {
  type: 'fixed' as const,
  day: officeDay,
  breakMinutes: 60,
  lateGraceMinutes: 0,
  earlyOutGraceMinutes: 0,
}

function daysOf(month: string): string[] {
  const [year, index] = month.split('-').map(Number)
  const count = new Date(Date.UTC(year ?? 2000, index ?? 1, 0)).getUTCDate()
  return Array.from({ length: count }, (_, day) => `${month}-${String(day + 1).padStart(2, '0')}`)
}

function weekday(date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return day === 0 ? 7 : day
}

/** UTC time of a Jakarta (UTC+7) local time on a date. */
function at(date: string, time: string): string {
  const [hours, minutes] = time.split(':').map(Number)
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCHours((hours ?? 0) - 7, minutes ?? 0)
  return value.toISOString()
}

/** One day of the fixture month. `today` decides what is past, in progress and to come. */
export function attendanceDayFixture(date: string, today: string): AttendanceDay {
  const workingDay = weekday(date) <= 5
  const holiday = date.endsWith('-25')
    ? {
        id: '01938000-0000-7000-8000-000000009925',
        name: 'Hari Raya Natal',
        type: 'national' as const,
        scope: 'group' as const,
      }
    : null
  const expected = workingDay && !holiday
  const base: AttendanceDay = {
    date,
    timezone: 'Asia/Jakarta',
    status: null,
    expected,
    workingDay,
    holiday,
    schedule: workingDay
      ? snapshot
      : { ...snapshot, day: { ...officeDay, working: false, start: null, end: null } },
    firstInAt: null,
    lastOutAt: null,
    presenceMinutes: 0,
    workedMinutes: 0,
    lateMinutes: 0,
    earlyOutMinutes: 0,
    shortMinutes: 0,
    eventCount: 0,
    flags: [],
    leave: null,
  }
  if (date > today) return base
  if (!workingDay) return { ...base, status: 'day_off' }
  if (holiday) return { ...base, status: 'holiday' }
  const day = date.slice(8)
  const status: AttendanceDayStatus =
    date === today ? 'open' : day === '04' ? 'absent' : day === '05' ? 'incomplete' : 'present'
  if (status === 'absent') return { ...base, status }
  const lateMinutes = day === '03' ? 12 : 0
  const firstInAt = at(date, lateMinutes > 0 ? '08:12' : '07:58')
  const lastOutAt = status === 'present' ? at(date, '17:05') : null
  const presence = lastOutAt
    ? Math.round((Date.parse(lastOutAt) - Date.parse(firstInAt)) / 60000)
    : 0
  return {
    ...base,
    status,
    firstInAt,
    lastOutAt,
    presenceMinutes: presence,
    workedMinutes: presence > 240 ? presence - 60 : presence,
    lateMinutes,
    eventCount: lastOutAt ? 2 : 1,
    flags: day === '02' ? ['outside_location'] : [],
  }
}

function summaryOf(days: readonly AttendanceDay[], today: string): AttendanceMonthSummary {
  const past = days.filter((day) => day.date <= today)
  const count = (statuses: AttendanceDayStatus[]) =>
    past.filter((day) => day.status !== null && statuses.includes(day.status)).length
  return {
    presentDays: count(['present', 'open', 'incomplete']),
    lateDays: past.filter((day) => day.lateMinutes > 0).length,
    lateMinutes: past.reduce((sum, day) => sum + day.lateMinutes, 0),
    earlyOutDays: past.filter((day) => day.earlyOutMinutes > 0).length,
    absentDays: count(['absent']),
    incompleteDays: count(['incomplete']),
    workedMinutes: past.reduce((sum, day) => sum + day.workedMinutes, 0),
    holidayDays: past.filter((day) => day.holiday && day.workingDay).length,
    onLeaveDays: past.reduce(
      (sum, day) => sum + (day.leave ? (day.leave.portion === 'full' ? 1 : 0.5) : 0),
      0,
    ),
  }
}

/** A month (`GET /me/attendance/days`) as of `today`. */
export function attendanceMonthFixture(month: string, today: string): AttendanceMonth {
  const days = daysOf(month).map((date) => attendanceDayFixture(date, today))
  return {
    month,
    timezone: 'Asia/Jakarta',
    attendanceStartDate: '2025-07-01',
    employment: { joinDate: '2025-07-01', endDate: null },
    summary: summaryOf(days, today),
    days,
  }
}

/** A day with its clock events (`GET /me/attendance/days/{date}`). */
export function attendanceDayDetailFixture(date: string, today: string): AttendanceDayDetail {
  const day = attendanceDayFixture(date, today)
  const outside = date.endsWith('-02')
  const events: AttendanceEvent[] = []
  if (day.firstInAt) {
    events.push(
      eventFixture({
        id: `01938000-0000-7000-8000-${date.replaceAll('-', '')}0001`,
        kind: 'in',
        occurredAt: day.firstInAt,
        localDate: date,
        location: outside
          ? { latitude: -6.2, longitude: 106.84, accuracyM: 15 }
          : { latitude: -6.175092, longitude: 106.827153, accuracyM: 12 },
        nearestLocation: {
          id: '01938000-0000-7000-8000-0000000010a1',
          code: 'JKT-HQ',
          name: 'Kantor Pusat Jakarta',
        },
        distanceM: outside ? 3084 : 33,
        withinLocation: !outside,
        flags: outside ? ['outside_location'] : [],
        note: outside ? 'Kunjungan ke klien di Kuningan' : null,
        address: outside ? 'Jl. HR Rasuna Said, Kuningan Timur, Setiabudi, Jakarta Selatan' : null,
      }),
    )
  }
  if (day.lastOutAt) {
    events.push(
      eventFixture({
        id: `01938000-0000-7000-8000-${date.replaceAll('-', '')}0002`,
        kind: 'out',
        occurredAt: day.lastOutAt,
        localDate: date,
        location: { latitude: -6.175092, longitude: 106.827153, accuracyM: 10 },
        nearestLocation: {
          id: '01938000-0000-7000-8000-0000000010a1',
          code: 'JKT-HQ',
          name: 'Kantor Pusat Jakarta',
        },
        distanceM: 33,
        withinLocation: true,
      }),
    )
  }
  return {
    day,
    events,
    canRequestCorrection: inCorrectionWindow(date, today),
    correction: null,
  }
}

/** ATT-12: the default correction window, 7 days back up to today. */
export function inCorrectionWindow(date: string, today: string, windowDays = 7): boolean {
  const days = (Date.parse(today) - Date.parse(date)) / 86_400_000
  return days >= 0 && days <= windowDays
}

/** HR clock-outs (ATT-11) the mocks recorded, by `<employeeId>:<date>`. */
export type HrClockOuts = ReadonlyMap<string, AttendanceEvent>

/** An HR clock-out (ATT-11) as the API stores it: `source: hr`, `manual`, no location. */
export function hrClockOutEventFixture(
  employeeId: string,
  date: string,
  time: string,
  reason: string,
): AttendanceEvent {
  const occurredAt = at(date, time)
  return eventFixture({
    id: `01938000-0000-7000-8000-${employeeId.slice(-4)}${date.replaceAll('-', '')}`,
    kind: 'out',
    occurredAt,
    localDate: date,
    flags: ['manual'],
    source: 'hr',
    note: reason,
    device: null,
  })
}

/** A day after HR recorded its missing clock-out: recomputed to present. */
export function withHrClockOut(
  detail: AttendanceDayDetail,
  event: AttendanceEvent,
): AttendanceDayDetail {
  const { day } = detail
  const presence = day.firstInAt
    ? Math.round((Date.parse(event.occurredAt) - Date.parse(day.firstInAt)) / 60000)
    : 0
  return {
    ...detail,
    day: {
      ...day,
      status: 'present',
      lastOutAt: event.occurredAt,
      presenceMinutes: presence,
      workedMinutes: presence > 240 ? presence - 60 : presence,
      eventCount: day.eventCount + 1,
      flags: [...new Set([...day.flags, 'manual' as const])],
    },
    events: [...detail.events, event],
  }
}

/** Approved leave days (ATT-13) the mocks apply, by `<employeeId>:<date>`. */
export type LeaveDays = ReadonlyMap<string, AttendanceDayLeave>

/** An approved leave day as attendance shows it: "Cuti tahunan" unless a test says otherwise. */
export function dayLeaveFixture(fields: Partial<AttendanceDayLeave> = {}): AttendanceDayLeave {
  return {
    requestId: '01938000-0000-7000-8000-00000000b201',
    leaveTypeName: 'Cuti tahunan',
    leaveTypeColor: 'blue',
    portion: 'full',
    ...fields,
  }
}

/**
 * A day with approved leave (ATT-13): a full day is `on_leave`, not expected, with no lateness and
 * `clocked_on_leave` when it has clock events; half a day keeps its status.
 */
export function withLeave(day: AttendanceDay, leave: AttendanceDayLeave): AttendanceDay {
  if (leave.portion !== 'full') return { ...day, leave }
  return {
    ...day,
    leave,
    status: 'on_leave',
    expected: false,
    lateMinutes: 0,
    earlyOutMinutes: 0,
    shortMinutes: 0,
    flags:
      day.eventCount > 0 ? [...new Set([...day.flags, 'clocked_on_leave' as const])] : day.flags,
  }
}

/** A correction (ATT-12) of one day as the mocks apply it. */
export interface DayCorrection {
  id: string
  status: AttendanceCorrectionStatus
  changes: readonly AttendanceCorrectionChange[]
  /** The final approver, or the HR user who applied it. */
  approvedBy: { userId: string; fullName: string } | null
}

/** Corrections (ATT-12) the mocks apply, by `<employeeId>:<date>`: the latest one of each day. */
export type DayCorrections = ReadonlyMap<string, DayCorrection>

/** Minutes after local midnight in Jakarta (UTC+7). */
function jakartaMinutes(iso: string): number {
  const date = new Date(Date.parse(iso) + 7 * 3600_000)
  return date.getUTCHours() * 60 + date.getUTCMinutes()
}

/**
 * A day after an approved correction (ATT-12): voided events stay listed and marked, added ones
 * have `source: correction`, and the day is computed again from the active events (08:00–17:00).
 * A pending correction only shows on the day as "Koreksi menunggu persetujuan".
 */
export function withCorrection(
  detail: AttendanceDayDetail,
  correction: DayCorrection,
  today: string,
): AttendanceDayDetail {
  const summary = { id: correction.id, status: correction.status }
  if (correction.status !== 'approved') {
    return {
      ...detail,
      correction: summary,
      canRequestCorrection: detail.canRequestCorrection && correction.status !== 'pending',
    }
  }
  const { day } = detail
  const voids = new Set(
    correction.changes.flatMap((change) => (change.action === 'void' ? [change.eventId] : [])),
  )
  const added = correction.changes.flatMap((change, index) => {
    if (change.action !== 'add') return []
    const [hours = 0, minutes = 0] = change.time.split(':').map(Number)
    const base = new Date(`${day.date}T00:00:00Z`)
    base.setUTCHours(hours - 7 + (change.nextDay ? 24 : 0), minutes)
    const occurredAt = base.toISOString()
    return [
      eventFixture({
        id: `${correction.id.slice(0, 32)}${String(index).padStart(4, '0')}`,
        kind: change.kind,
        occurredAt,
        localDate: day.date,
        source: 'correction',
        flags: ['correction'],
        device: null,
        correctionId: correction.id,
        correctionApprovedBy: correction.approvedBy,
      }),
    ]
  })
  const events = [
    ...detail.events.map((event) =>
      voids.has(event.id) ? { ...event, voided: true, voidedByCorrectionId: correction.id } : event,
    ),
    ...added,
  ].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
  const active = events.filter((event) => !event.voided)
  const firstIn = active.find((event) => event.kind === 'in')
  const lastOut = active.findLast((event) => event.kind === 'out')
  const last = active[active.length - 1]
  let presence = 0
  for (let index = 0; index + 1 < active.length; index += 2) {
    const start = active[index]
    const end = active[index + 1]
    if (start?.kind === 'in' && end?.kind === 'out') {
      presence += Math.round((Date.parse(end.occurredAt) - Date.parse(start.occurredAt)) / 60000)
    }
  }
  const computed =
    day.status === null ||
    ['present', 'open', 'incomplete', 'absent', 'pending'].includes(day.status)
  const status: AttendanceDay['status'] = !computed
    ? day.status
    : !last
      ? day.date === today
        ? 'pending'
        : 'absent'
      : last.kind === 'out'
        ? 'present'
        : day.date === today
          ? 'open'
          : 'incomplete'
  return {
    ...detail,
    correction: summary,
    events,
    day: {
      ...day,
      status,
      firstInAt: firstIn?.occurredAt ?? null,
      lastOutAt: lastOut?.occurredAt ?? null,
      presenceMinutes: presence,
      workedMinutes: presence > 240 ? presence - 60 : presence,
      lateMinutes:
        day.expected && firstIn ? Math.max(0, jakartaMinutes(firstIn.occurredAt) - 8 * 60) : 0,
      eventCount: active.length,
      flags: [...new Set([...active.flatMap((event) => event.flags), 'correction' as const])],
    },
  }
}

/** One employee's day with any HR clock-out, approved leave and correction applied. */
export function employeeDayDetail(
  employeeId: string,
  date: string,
  today: string,
  hrOuts: HrClockOuts = new Map(),
  leaveDays: LeaveDays = new Map(),
  corrections: DayCorrections = new Map(),
): AttendanceDayDetail {
  const detail = attendanceDayDetailFixture(date, today)
  const event = hrOuts.get(`${employeeId}:${date}`)
  const clocked = event ? withHrClockOut(detail, event) : detail
  const correction = corrections.get(`${employeeId}:${date}`)
  const corrected = correction ? withCorrection(clocked, correction, today) : clocked
  const leave = leaveDays.get(`${employeeId}:${date}`)
  return leave ? { ...corrected, day: withLeave(corrected.day, leave) } : corrected
}

/** One employee's month with any HR clock-outs, approved leave and corrections applied. */
export function employeeMonth(
  employeeId: string,
  month: string,
  today: string,
  hrOuts: HrClockOuts = new Map(),
  leaveDays: LeaveDays = new Map(),
  corrections: DayCorrections = new Map(),
): AttendanceMonth {
  const days = daysOf(month).map(
    (date) => employeeDayDetail(employeeId, date, today, hrOuts, leaveDays, corrections).day,
  )
  return { ...attendanceMonthFixture(month, today), summary: summaryOf(days, today), days }
}
