import type {
  AttendanceDayDetail,
  AttendanceMonth,
  RecomputeAttendanceDaysAccepted,
  RecomputeAttendanceDaysRequest,
} from '../../src/api/generated/model'
import { employeeDayDetail, employeeMonth } from '../../src/test/fixtures/attendance-days'
import type { MockApi } from './api'
import { problemResponse } from './api'
import { signedInEmployee } from './mock-clock'
import { fieldProblem } from './mock-work-locations'

/** Today in Jakarta, `YYYY-MM-DD`. */
export function jakartaToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
}

/**
 * Attendance days (ATT-07, ATT-08): the signed-in employee's months and days from the day
 * fixtures (relative to today), and the recompute request.
 */
export function registerDays(api: MockApi): void {
  api.on('GET', '/api/v1/me/attendance/days', (request) => {
    const found = signedInEmployee(api, request)
    if (!('employee' in found)) return found
    const today = jakartaToday()
    const month = request.url.searchParams.get('month') ?? today.slice(0, 7)
    return {
      json: employeeMonth(
        found.employee.id,
        month,
        today,
        api.hrClockOuts,
        api.attendanceLeave,
        api.correctionDays(),
      ) satisfies AttendanceMonth,
    }
  })
  api.on('GET', '/api/v1/me/attendance/days/:date', (request) => {
    const found = signedInEmployee(api, request)
    if (!('employee' in found)) return found
    const date = request.params.date ?? ''
    if (date < found.employee.joinDate) return problemResponse(404, 'NOT_FOUND')
    return {
      json: employeeDayDetail(
        found.employee.id,
        date,
        jakartaToday(),
        api.hrClockOuts,
        api.attendanceLeave,
        api.correctionDays(),
      ) satisfies AttendanceDayDetail,
    }
  })
  api.on('POST', '/api/v1/attendance/days/recompute', (request) =>
    api.requireTenant(request, 'attendance.day.recompute', (companyId) => {
      const input = request.body as RecomputeAttendanceDaysRequest
      if (input.to < input.from) return fieldProblem('DATE_RANGE_INVALID', 'from')
      const days = (Date.parse(input.to) - Date.parse(input.from)) / 86_400_000 + 1
      if (days > 93) return fieldProblem('DATE_RANGE_TOO_LONG', 'to')
      api.recomputes.push(input)
      const all = (api.employees.get(companyId) ?? []).filter(
        (employee) => employee.status === 'active',
      )
      return {
        status: 202,
        json: {
          from: input.from,
          to: input.to,
          employeeCount: input.employeeIds?.length ?? all.length,
        } satisfies RecomputeAttendanceDaysAccepted,
      }
    }),
  )
}
