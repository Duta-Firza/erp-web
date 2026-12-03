/*
 * Attendance reports (ATT-10) for the MSW handlers and the Playwright API mock, built from
 * employee records and the day fixtures: the same month for everyone, with an incomplete day on
 * the 5th. Relative imports only.
 */
import type {
  AttendanceDailyRow,
  AttendanceDayStatus,
  AttendanceEvent,
  AttendanceEventFlag,
  AttendanceEventRow,
  AttendanceRecapRow,
  AttendanceReportEmployee,
  AttendanceReportPlace,
  AttendanceReportView,
  Employee,
  EmploymentType,
  WorkArrangement,
} from '../../api/generated/model'
import {
  type DayCorrections,
  employeeDayDetail,
  type HrClockOuts,
  type LeaveDays,
} from './attendance-days'

export interface ReportFilters {
  from: string
  to: string
  departmentId?: string
  workLocationId?: string
  employmentType?: EmploymentType
  workArrangement?: WorkArrangement
  q?: string
  status?: AttendanceDayStatus
  /** Events with any of these flags. */
  flags?: readonly AttendanceEventFlag[]
  /** Events voided by a correction too (ATT-12). */
  includeVoided?: boolean
}

export function reportEmployeeOf(employee: Employee): AttendanceReportEmployee {
  return {
    employeeId: employee.id,
    employeeNo: employee.employeeNo,
    fullName: employee.person.fullName,
    department: employee.department,
    workLocation: employee.workLocation,
    employmentType: employee.employmentType,
    workArrangement: employee.workArrangement,
    joinDate: employee.joinDate,
    endDate: employee.endDate,
  }
}

/** Whether a report period is valid for a view, as the API checks it. */
export function reportPeriodProblem(
  view: AttendanceReportView,
  from: string,
  to: string,
): 'DATE_RANGE_INVALID' | 'DATE_RANGE_TOO_LONG' | null {
  if (from > to) return 'DATE_RANGE_INVALID'
  if (view === 'recap') {
    const [year = 0, month = 1, day = 1] = from.split('-').map(Number)
    const index = year * 12 + month - 1 + 3
    const last = new Date(Date.UTC(Math.floor(index / 12), (index % 12) + 1, 0)).getUTCDate()
    const limit = `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`
    return to >= limit ? 'DATE_RANGE_TOO_LONG' : null
  }
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1
  return days > 31 ? 'DATE_RANGE_TOO_LONG' : null
}

function datesOf(from: string, to: string): string[] {
  const dates: string[] = []
  for (let time = Date.parse(from); time <= Date.parse(to); time += 86_400_000) {
    dates.push(new Date(time).toISOString().slice(0, 10))
  }
  return dates
}

function matchesEmployee(employee: Employee, filters: ReportFilters): boolean {
  const text = filters.q?.toLowerCase()
  return (
    (!filters.departmentId || employee.departmentId === filters.departmentId) &&
    (!filters.workLocationId || employee.workLocationId === filters.workLocationId) &&
    (!filters.employmentType || employee.employmentType === filters.employmentType) &&
    (!filters.workArrangement || employee.workArrangement === filters.workArrangement) &&
    (!text ||
      employee.person.fullName.toLowerCase().includes(text) ||
      employee.employeeNo.toLowerCase().includes(text))
  )
}

function activeOn(employee: Employee, date: string): boolean {
  return employee.joinDate <= date && (employee.endDate === null || date <= employee.endDate)
}

function placeOf(event: AttendanceEvent): AttendanceReportPlace {
  return {
    nearestLocation: event.nearestLocation && { ...event.nearestLocation, archived: false },
    withinLocation: event.withinLocation,
    distanceM: event.distanceM,
    address: event.address,
  }
}

function sorted(employees: readonly Employee[], filters: ReportFilters): Employee[] {
  return employees
    .filter((employee) => matchesEmployee(employee, filters))
    .sort((a, b) => a.person.fullName.localeCompare(b.person.fullName))
}

/** `GET /attendance/reports/daily`: one row per employee and day, up to today. */
export function dailyRowsFixture(
  employees: readonly Employee[],
  filters: ReportFilters,
  today: string,
  hrOuts?: HrClockOuts,
  leaveDays?: LeaveDays,
  corrections?: DayCorrections,
): AttendanceDailyRow[] {
  const rows: AttendanceDailyRow[] = []
  for (const employee of sorted(employees, filters)) {
    for (const date of datesOf(filters.from, filters.to)) {
      if (date > today || !activeOn(employee, date)) continue
      const detail = employeeDayDetail(employee.id, date, today, hrOuts, leaveDays, corrections)
      const day = detail.day
      const events = detail.events.filter((event) => !event.voided)
      if (day.status === null || (filters.status && day.status !== filters.status)) continue
      const firstIn = events.find((event) => event.kind === 'in')
      const lastOut = events.findLast((event) => event.kind === 'out')
      rows.push({
        date,
        employee: reportEmployeeOf(employee),
        status: day.status,
        expected: day.expected,
        timezone: day.timezone,
        schedule: day.schedule,
        firstInAt: day.firstInAt,
        firstInPlace: firstIn ? placeOf(firstIn) : null,
        lastOutAt: day.lastOutAt,
        lastOutPlace: lastOut && lastOut.source !== 'hr' ? placeOf(lastOut) : null,
        presenceMinutes: day.presenceMinutes,
        workedMinutes: day.workedMinutes,
        lateMinutes: day.lateMinutes,
        earlyOutMinutes: day.earlyOutMinutes,
        shortMinutes: day.shortMinutes,
        flags: day.flags,
        leave: day.leave,
      })
    }
  }
  return rows
}

/** `GET /attendance/reports/recap`: one row per employee with any day in the period. */
export function recapRowsFixture(
  employees: readonly Employee[],
  filters: ReportFilters,
  today: string,
  hrOuts?: HrClockOuts,
  leaveDays?: LeaveDays,
  corrections?: DayCorrections,
): AttendanceRecapRow[] {
  const { status: _status, ...rest } = filters
  const daily = dailyRowsFixture(employees, rest, today, hrOuts, leaveDays, corrections)
  const events = eventRowsFixture(employees, rest, today, hrOuts, corrections)
  return sorted(employees, filters).flatMap((employee) => {
    const days = daily.filter((row) => row.employee.employeeId === employee.id)
    if (days.length === 0) return []
    const flagged = (flag: AttendanceEventFlag) =>
      events.filter((row) => row.employee.employeeId === employee.id && row.flags.includes(flag))
        .length
    const count = (statuses: readonly AttendanceDayStatus[]) =>
      days.filter((row) => statuses.includes(row.status)).length
    const sum = (pick: (row: AttendanceDailyRow) => number) =>
      days.reduce((total, row) => total + pick(row), 0)
    /** ATT-13: a day with half a day of leave counts 0.5 of an expected or absent day. */
    const share = (row: AttendanceDailyRow) => (row.leave ? 0.5 : 1)
    return [
      {
        employee: reportEmployeeOf(employee),
        expectedDays: sum((row) => (row.expected ? share(row) : 0)),
        presentDays: count(['present', 'open', 'incomplete']),
        lateDays: days.filter((row) => row.lateMinutes > 0).length,
        lateMinutes: sum((row) => row.lateMinutes),
        earlyOutDays: days.filter((row) => row.earlyOutMinutes > 0).length,
        earlyOutMinutes: sum((row) => row.earlyOutMinutes),
        shortDays: days.filter((row) => row.shortMinutes > 0).length,
        shortMinutes: sum((row) => row.shortMinutes),
        absentDays: sum((row) => (row.status === 'absent' ? share(row) : 0)),
        incompleteDays: count(['incomplete']),
        holidayDays: count(['holiday']),
        onLeaveDays: sum((row) => (row.leave ? (row.leave.portion === 'full' ? 1 : 0.5) : 0)),
        correctedDays: days.filter((row) => row.flags.includes('correction')).length,
        workedMinutes: sum((row) => row.workedMinutes),
        flaggedEvents: {
          outsideLocation: flagged('outside_location'),
          offline: flagged('offline'),
          lowAccuracy: flagged('low_accuracy'),
        },
      },
    ]
  })
}

/** `GET /attendance/reports/events`: one row per clock event, oldest first. */
export function eventRowsFixture(
  employees: readonly Employee[],
  filters: ReportFilters,
  today: string,
  hrOuts?: HrClockOuts,
  corrections?: DayCorrections,
): AttendanceEventRow[] {
  const rows: AttendanceEventRow[] = []
  for (const employee of sorted(employees, filters)) {
    for (const date of datesOf(filters.from, filters.to)) {
      if (date > today || !activeOn(employee, date)) continue
      const detail = employeeDayDetail(employee.id, date, today, hrOuts, undefined, corrections)
      for (const event of detail.events) {
        if (event.voided && !filters.includeVoided) continue
        if (filters.flags?.length && !event.flags.some((flag) => filters.flags?.includes(flag))) {
          continue
        }
        rows.push({
          id: `${event.id.slice(0, 24)}${employee.id.slice(-4)}${event.id.slice(-8)}`,
          date,
          employee: reportEmployeeOf(employee),
          occurredAt: event.occurredAt,
          timezone: event.timezone,
          kind: event.kind,
          source: event.source,
          nearestLocation: event.nearestLocation && { ...event.nearestLocation, archived: false },
          withinLocation: event.withinLocation,
          distanceM: event.distanceM,
          address: event.address,
          accuracyM: event.location?.accuracyM ?? null,
          latitude: event.location?.latitude ?? null,
          longitude: event.location?.longitude ?? null,
          anonymized: false,
          flags: event.flags,
          note: event.note,
          device: event.device,
          voided: event.voided,
          correctionId: event.correctionId,
        })
      }
    }
  }
  return rows.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
}

/** One page of rows for a numeric cursor (the offset), as the mocks paginate. */
export function pageOf<T>(
  rows: readonly T[],
  cursor: string | null,
  limit: number,
): { data: T[]; nextCursor: string | null } {
  const start = cursor ? Number(cursor) : 0
  const end = start + limit
  return { data: rows.slice(start, end), nextCursor: end < rows.length ? String(end) : null }
}
