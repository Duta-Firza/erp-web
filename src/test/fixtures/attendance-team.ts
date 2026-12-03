/*
 * The team view (ATT-09) for the MSW handlers and the Playwright API mock, built from employee
 * records: Andi has not clocked in, Siti is in at the head office, Dewi is late and outside every
 * work location. Relative imports only.
 */
import type {
  AttendanceDayLeave,
  DirectoryCard,
  Employee,
  TeamAttendance,
  TeamAttendanceCounts,
  TeamAttendanceMap,
  TeamAttendancePerson,
  TeamFilter,
  TeamScope,
} from '../../api/generated/model'
import { ids } from './index'
import { workLocationFixtures } from './work-locations'

const hq = {
  id: '01938000-0000-7000-8000-0000000010a1',
  code: 'JKT-HQ',
  name: 'Kantor Pusat Jakarta',
}

export function directoryCardOf(employee: Employee): DirectoryCard {
  const position = employee.positions.find((held) => held.isPrimary && held.active)
  return {
    employeeId: employee.id,
    fullName: employee.person.fullName,
    avatarUrl: employee.person.avatarUrl,
    department: employee.department,
    primaryPosition: position
      ? {
          id: position.position.id,
          code: position.position.code,
          title: position.position.title,
          archived: false,
        }
      : null,
  }
}

/** UTC time of a Jakarta (UTC+7) local time on a date. */
function at(date: string, time: string): string {
  const [hours, minutes] = time.split(':').map(Number)
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCHours((hours ?? 0) - 7, minutes ?? 0)
  return value.toISOString()
}

/**
 * One person's day in the team view, decided by the employee number, with approved leave (ATT-13)
 * applied: a full day is "Cuti", half a day keeps the status.
 */
export function teamPersonFixture(
  employee: Employee,
  date: string,
  leaveDays: ReadonlyMap<string, AttendanceDayLeave> = new Map(),
): TeamAttendancePerson {
  const person = clockedPersonFixture(employee, date)
  const leave = leaveDays.get(`${employee.id}:${date}`)
  if (!leave) return person
  if (leave.portion !== 'full') return { ...person, leave }
  return {
    ...person,
    leave,
    status: 'on_leave',
    expected: false,
    lateMinutes: 0,
    earlyOutMinutes: 0,
    flags: person.firstInAt ? [...person.flags, 'clocked_on_leave'] : person.flags,
  }
}

function clockedPersonFixture(employee: Employee, date: string): TeamAttendancePerson {
  const base: TeamAttendancePerson = {
    employee: directoryCardOf(employee),
    status: 'absent',
    expected: true,
    firstInAt: null,
    lastOutAt: null,
    lateMinutes: 0,
    earlyOutMinutes: 0,
    place: null,
    flags: [],
    leave: null,
  }
  if (employee.employeeNo === 'DF-001') return { ...base, status: 'pending' }
  if (employee.employeeNo === 'DF-002') {
    const firstInAt = at(date, '07:55')
    return {
      ...base,
      status: 'open',
      firstInAt,
      place: {
        kind: 'in',
        occurredAt: firstInAt,
        nearestLocation: hq,
        withinLocation: true,
        distanceM: 20,
        address: null,
        source: 'online',
      },
    }
  }
  if (employee.employeeNo === 'DF-003') {
    const firstInAt = at(date, '08:12')
    return {
      ...base,
      status: 'open',
      firstInAt,
      lateMinutes: 12,
      flags: ['outside_location'],
      place: {
        kind: 'in',
        occurredAt: firstInAt,
        nearestLocation: hq,
        withinLocation: false,
        distanceM: 3084,
        address: 'Jl. HR Rasuna Said, Kuningan Timur, Setiabudi, Jakarta Selatan',
        source: 'online',
      },
    }
  }
  return base
}

function countsOf(people: readonly TeamAttendancePerson[]): TeamAttendanceCounts {
  const status = (...statuses: string[]) =>
    people.filter((person) => person.status !== null && statuses.includes(person.status)).length
  return {
    present: status('present', 'open', 'incomplete'),
    late: people.filter((person) => person.lateMinutes > 0).length,
    pending: status('pending'),
    absent: status('absent'),
    incomplete: status('incomplete'),
    onLeave: status('on_leave'),
    off: status('holiday', 'day_off'),
  }
}

function matches(person: TeamAttendancePerson, filter: TeamFilter | undefined): boolean {
  if (!filter) return true
  if (filter === 'present') return ['present', 'open', 'incomplete'].includes(person.status ?? '')
  if (filter === 'late') return person.lateMinutes > 0
  if (filter === 'off') return ['holiday', 'day_off'].includes(person.status ?? '')
  if (filter === 'onLeave') return person.status === 'on_leave'
  return person.status === filter
}

/** `GET /attendance/team` for the people in scope; the filter and search narrow the people only. */
export function teamAttendanceFixture(
  employees: readonly Employee[],
  date: string,
  scope: TeamScope,
  filter?: TeamFilter,
  query?: string,
  leaveDays?: ReadonlyMap<string, AttendanceDayLeave>,
): TeamAttendance {
  const all = employees
    .map((employee) => teamPersonFixture(employee, date, leaveDays))
    .sort((a, b) => a.employee.fullName.localeCompare(b.employee.fullName))
  const text = query?.toLowerCase()
  return {
    date,
    scope,
    timezone: 'Asia/Jakarta',
    counts: countsOf(all),
    people: all.filter(
      (person) =>
        matches(person, filter) && (!text || person.employee.fullName.toLowerCase().includes(text)),
    ),
  }
}

/** `GET /attendance/team/map`: the latest event per person with coordinates, and DF's locations. */
export function teamMapFixture(
  employees: readonly Employee[],
  date: string,
  scope: TeamScope,
): TeamAttendanceMap {
  const markers: TeamAttendanceMap['markers'] = []
  for (const employee of employees) {
    const person = clockedPersonFixture(employee, date)
    if (!person.place) continue
    const outside = person.place.withinLocation === false
    markers.push({
      employee: person.employee,
      event: {
        id: `01938000-0000-7000-8000-${employee.id.slice(-12)}`,
        kind: person.place.kind,
        occurredAt: person.place.occurredAt,
        latitude: outside ? -6.2 : -6.175192,
        longitude: outside ? 106.84 : 106.827153,
        accuracyM: 12,
        withinLocation: person.place.withinLocation,
        distanceM: person.place.distanceM,
        nearestLocation: person.place.nearestLocation,
        flags: person.flags.flatMap((flag) => (flag === 'clocked_on_leave' ? [] : [flag])),
      },
    })
  }
  return {
    date,
    scope,
    timezone: 'Asia/Jakarta',
    markers,
    withoutLocation: [],
    locations: (workLocationFixtures().get(ids.df) ?? []).map((location) => ({
      id: location.id,
      code: location.code,
      name: location.name,
      latitude: location.latitude,
      longitude: location.longitude,
      radiusM: location.radiusM,
    })),
  }
}
