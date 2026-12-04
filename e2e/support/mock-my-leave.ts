import type {
  Employee,
  LeaveBalance,
  LeaveCalendar,
  LeaveCalendarScope,
  LeaveRequestPage,
  MyLeaveBalanceList,
  MyLeaveUsage,
} from '../../src/api/generated/model'
import {
  annualBalanceFixture,
  type CalendarLeave,
  leaveCalendarFixture,
  leaveRequestOf,
  usageFixture,
} from '../../src/test/fixtures/leave-mine'
import type { MockApi, MockRequest, MockResponse } from './api'
import { problemResponse } from './api'
import { signedInEmployee } from './mock-clock'
import { jakartaToday } from './mock-days'

/**
 * "Cuti saya" (LEV-06) and the team leave calendar (LEV-07): the signed-in employee's balances
 * (Dewi's annual leave unless `api.myLeaveBalances` says otherwise), requests from the leave
 * requests mock, untracked usage, and the calendar of the viewer's reports or company from
 * `api.calendarLeaves` and the active days of pending and approved requests.
 */
export function registerMyLeave(api: MockApi): void {
  api.on('GET', '/api/v1/me/leave/balances', (request) => {
    const found = signedInEmployee(api, request)
    if (!('employee' in found)) return found
    const today = jakartaToday()
    const periodStart = request.url.searchParams.get('periodStart')
    const balances = api.myLeaveBalances.get(found.employee.id) ?? [annualBalanceFixture(today)]
    const year = periodStart?.slice(0, 4)
    return {
      json: balances.map(
        (balance): LeaveBalance =>
          year
            ? {
                ...balance,
                period: { start: `${year}-01-01`, end: `${year}-12-31` },
              }
            : balance,
      ) satisfies MyLeaveBalanceList,
    }
  })

  api.on('GET', '/api/v1/me/leave/requests', (request) => {
    const found = signedInEmployee(api, request)
    if (!('employee' in found)) return found
    const params = request.url.searchParams
    const status = params.get('status')
    const year = params.get('year')
    const from = params.get('from')
    const data = api.leaveRequests
      .filter((leave) => leave.companyId === found.companyId && leave.userId === api.me?.user.id)
      .map((leave) => leaveRequestOf(leave.detail))
      .filter(
        (row) =>
          (!status || row.status === status) &&
          (!year || row.startDate.startsWith(year) || row.endDate.startsWith(year)) &&
          (!from || row.endDate >= from),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    return { json: { data, nextCursor: null } satisfies LeaveRequestPage }
  })

  api.on('GET', '/api/v1/me/leave/usage', (request) => {
    const found = signedInEmployee(api, request)
    if (!('employee' in found)) return found
    return { json: usageFixture(jakartaToday()) satisfies MyLeaveUsage }
  })

  /** The viewer's reports, direct or down to ten levels, among the company's active employees. */
  const reportsOf = (employees: readonly Employee[], self: Employee, all: boolean) => {
    const found: Employee[] = []
    const visit = (managerId: string, depth: number) => {
      if (depth > 10) return
      for (const report of employees) {
        if (report.managerEmployeeId !== managerId) continue
        found.push(report)
        if (all) visit(report.id, depth + 1)
      }
    }
    visit(self.id, 1)
    return found
  }

  api.on('GET', '/api/v1/leave/calendar', (request: MockRequest): MockResponse => {
    const me = api.me
    if (!me) return problemResponse(401, 'UNAUTHENTICATED')
    const companyId = request.request.headers()['x-company-id']
    if (!companyId) return problemResponse(403, 'TENANT_REQUIRED')
    const membership = me.companies.find((company) => company.id === companyId)
    if (!membership) return problemResponse(403, 'TENANT_FORBIDDEN')
    const employees = (api.employees.get(companyId) ?? []).filter(
      (item) => item.status === 'active',
    )
    const self = employees.find((item) => item.person.email === me.user.email)
    const readsCompany = membership.permissions.includes('leave.record.read')
    const params = request.url.searchParams
    const asked = params.get('scope') as LeaveCalendarScope | null
    const scope: LeaveCalendarScope = asked ?? (readsCompany ? 'company' : 'direct')
    if (scope === 'company' && !readsCompany) return problemResponse(403, 'FORBIDDEN')
    const department = params.get('departmentId')
    const people =
      scope === 'company'
        ? employees.filter((item) => !department || item.departmentId === department)
        : self
          ? reportsOf(employees, self, scope === 'all')
          : []
    const fromRequests: CalendarLeave[] = api.leaveRequests
      .filter(
        (leave) =>
          leave.companyId === companyId &&
          (leave.detail.status === 'approved' || leave.detail.status === 'pending'),
      )
      .flatMap((leave) =>
        leave.detail.days
          .filter((day) => day.active)
          .map((day) => {
            const employee = employees.find((item) => item.id === leave.detail.employee.id)
            return {
              employeeId: leave.detail.employee.id,
              fullName: leave.detail.employee.fullName,
              positionTitle:
                employee?.positions.find((held) => held.isPrimary)?.position.title ?? null,
              date: day.date,
              leaveType: leave.detail.leaveType,
              portion: day.portion,
              status:
                leave.detail.status === 'pending' ? ('pending' as const) : ('approved' as const),
              requestId: leave.detail.id,
            }
          }),
      )
    return {
      json: leaveCalendarFixture(
        [...api.calendarLeaves, ...fromRequests],
        params.get('from') ?? '',
        params.get('to') ?? '',
        {
          scope,
          employeeIds: people.map((item) => item.id),
          includePending: params.get('includePending') !== 'false',
          leaveTypeId: params.get('leaveTypeId') ?? undefined,
          // HR, and the person's direct manager (who approves it), may open the request.
          canOpen: (leave) =>
            readsCompany ||
            employees.find((item) => item.id === leave.employeeId)?.managerEmployeeId === self?.id,
        },
      ) satisfies LeaveCalendar,
    }
  })
}
