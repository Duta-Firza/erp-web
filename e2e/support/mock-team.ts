import type {
  AttendanceDayDetail,
  AttendanceMonth,
  Employee,
  TeamAttendance,
  TeamAttendanceMap,
  TeamFilter,
  TeamScope,
} from '../../src/api/generated/model'
import { employeeDayDetail, employeeMonth } from '../../src/test/fixtures/attendance-days'
import { teamAttendanceFixture, teamMapFixture } from '../../src/test/fixtures/attendance-team'
import type { MockApi, MockRequest, MockResponse } from './api'
import { problemResponse } from './api'
import { jakartaToday } from './mock-days'

/**
 * Team attendance (ATT-09): the viewer's reports (direct, or all down to ten levels), or the
 * whole company with `attendance.record.read`, and their months and days. People outside the
 * scope answer 404, like the API.
 */
export function registerTeam(api: MockApi): void {
  const viewer = (request: MockRequest) => {
    if (!api.me) return problemResponse(401, 'UNAUTHENTICATED')
    const companyId = request.request.headers()['x-company-id']
    if (!companyId) return problemResponse(403, 'TENANT_REQUIRED')
    const membership = api.me.companies.find((company) => company.id === companyId)
    if (!membership) return problemResponse(403, 'TENANT_FORBIDDEN')
    const employees = (api.employees.get(companyId) ?? []).filter(
      (item) => item.status === 'active',
    )
    const self = employees.find((item) => item.person.email === api.me?.user.email)
    const reports = (all: boolean): Employee[] => {
      const found: Employee[] = []
      const visit = (managerId: string, depth: number) => {
        if (depth > 10) return
        for (const report of employees) {
          if (report.managerEmployeeId !== managerId) continue
          found.push(report)
          if (all) visit(report.id, depth + 1)
        }
      }
      if (self) visit(self.id, 1)
      return found
    }
    return {
      employees,
      reports,
      readsCompany: membership.permissions.includes('attendance.record.read'),
    }
  }
  const inScope = (
    request: MockRequest,
  ): { people: Employee[]; scope: TeamScope } | MockResponse => {
    const found = viewer(request)
    if (!('employees' in found)) return found
    const asked = request.url.searchParams.get('scope') as TeamScope | null
    const scope: TeamScope = asked ?? (found.reports(false).length > 0 ? 'direct' : 'company')
    if (scope === 'company') {
      if (!found.readsCompany) return problemResponse(403, 'FORBIDDEN')
      const department = request.url.searchParams.get('departmentId')
      return {
        scope,
        people: found.employees.filter((item) => !department || item.departmentId === department),
      }
    }
    return { scope, people: found.reports(scope === 'all') }
  }

  api.on('GET', '/api/v1/attendance/team', (request) => {
    const found = inScope(request)
    if (!('people' in found)) return found
    const params = request.url.searchParams
    return {
      json: teamAttendanceFixture(
        found.people,
        params.get('date') ?? jakartaToday(),
        found.scope,
        (params.get('status') as TeamFilter | null) ?? undefined,
        params.get('q') ?? undefined,
        api.attendanceLeave,
      ) satisfies TeamAttendance,
    }
  })
  api.on('GET', '/api/v1/attendance/team/map', (request) => {
    const found = inScope(request)
    if (!('people' in found)) return found
    return {
      json: teamMapFixture(
        found.people,
        request.url.searchParams.get('date') ?? jakartaToday(),
        found.scope,
      ) satisfies TeamAttendanceMap,
    }
  })
  const member = (request: MockRequest): Employee | MockResponse => {
    const found = viewer(request)
    if (!('employees' in found)) return found
    const visible = found.readsCompany ? found.employees : found.reports(true)
    return (
      visible.find((item) => item.id === request.params.id) ?? problemResponse(404, 'NOT_FOUND')
    )
  }
  api.on('GET', '/api/v1/attendance/employees/:id/days', (request) => {
    const found = member(request)
    if (!('person' in found)) return found
    const today = jakartaToday()
    const month = request.url.searchParams.get('month') ?? today.slice(0, 7)
    return {
      json: employeeMonth(
        found.id,
        month,
        today,
        api.hrClockOuts,
        api.attendanceLeave,
        api.correctionDays(),
      ) satisfies AttendanceMonth,
    }
  })
  api.on('GET', '/api/v1/attendance/employees/:id/days/:date', (request) => {
    const found = member(request)
    if (!('person' in found)) return found
    // Someone else's day: only the employee asks for a correction of it (ATT-12).
    return {
      json: {
        ...employeeDayDetail(
          found.id,
          request.params.date ?? '',
          jakartaToday(),
          api.hrClockOuts,
          api.attendanceLeave,
          api.correctionDays(),
        ),
        canRequestCorrection: false,
      } satisfies AttendanceDayDetail,
    }
  })
}
