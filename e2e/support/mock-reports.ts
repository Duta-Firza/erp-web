import type {
  AttendanceDayStatus,
  AttendanceEventFlag,
  AttendanceReportView,
  EmploymentType,
  HrClockOutRequest,
  HrClockOutResult,
  WorkArrangement,
} from '../../src/api/generated/model'
import { problem as problemDocument } from '../../src/test/fixtures'
import { employeeDayDetail, hrClockOutEventFixture } from '../../src/test/fixtures/attendance-days'
import {
  dailyRowsFixture,
  eventRowsFixture,
  pageOf,
  type ReportFilters,
  recapRowsFixture,
  reportPeriodProblem,
} from '../../src/test/fixtures/attendance-reports'
import type { MockApi, MockRequest, MockResponse } from './api'
import { problemResponse } from './api'
import { jakartaToday } from './mock-days'
import { fieldProblem } from './mock-work-locations'

function filtersOf(request: MockRequest): ReportFilters {
  const params = request.url.searchParams
  const text = (name: string) => params.get(name) ?? undefined
  return {
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    departmentId: text('departmentId'),
    workLocationId: text('workLocationId'),
    employmentType: text('employmentType') as EmploymentType | undefined,
    workArrangement: text('workArrangement') as WorkArrangement | undefined,
    q: text('q'),
    status: text('status') as AttendanceDayStatus | undefined,
    flags: text('flags')?.split(',') as AttendanceEventFlag[] | undefined,
    includeVoided: text('includeVoided') === 'true',
  }
}

/**
 * Attendance reports (ATT-10) from the employee records and day fixtures, with the period limits
 * of the API, and the HR clock-out (ATT-11) on incomplete days.
 */
export function registerReports(api: MockApi): void {
  const report = (
    view: AttendanceReportView,
    request: MockRequest,
    rows: (filters: ReportFilters, companyId: string) => unknown[],
  ): MockResponse | Promise<MockResponse> =>
    api.requireTenant(request, 'attendance.report.read', (companyId) => {
      const filters = filtersOf(request)
      const problem = reportPeriodProblem(view, filters.from, filters.to)
      if (problem) return fieldProblem(problem, problem === 'DATE_RANGE_INVALID' ? 'from' : 'to')
      const limit = Number(request.url.searchParams.get('limit') ?? 50)
      return {
        json: pageOf(rows(filters, companyId), request.url.searchParams.get('cursor'), limit),
      }
    })
  const employeesOf = (companyId: string) => api.employees.get(companyId) ?? []

  api.on('GET', '/api/v1/attendance/reports/recap', (request) =>
    report('recap', request, (filters, companyId) =>
      recapRowsFixture(
        employeesOf(companyId),
        filters,
        jakartaToday(),
        api.hrClockOuts,
        api.attendanceLeave,
        api.correctionDays(),
      ),
    ),
  )
  api.on('GET', '/api/v1/attendance/reports/daily', (request) =>
    report('daily', request, (filters, companyId) =>
      dailyRowsFixture(
        employeesOf(companyId),
        filters,
        jakartaToday(),
        api.hrClockOuts,
        api.attendanceLeave,
        api.correctionDays(),
      ),
    ),
  )
  api.on('GET', '/api/v1/attendance/reports/events', (request) =>
    report('events', request, (filters, companyId) =>
      eventRowsFixture(
        employeesOf(companyId),
        filters,
        jakartaToday(),
        api.hrClockOuts,
        api.correctionDays(),
      ),
    ),
  )
  api.on('GET', '/api/v1/attendance/reports/:view/export', (request) =>
    api.requireTenant(request, 'attendance.report.export', (companyId) => {
      const view = request.params.view as AttendanceReportView
      const filters = filtersOf(request)
      const problem = reportPeriodProblem(view, filters.from, filters.to)
      if (problem) return fieldProblem(problem, problem === 'DATE_RANGE_INVALID' ? 'from' : 'to')
      if (api.exportTooLarge) {
        return {
          status: 422,
          json: { ...problemDocument(422, 'EXPORT_TOO_LARGE'), rowCount: 123456, maxRows: 100000 },
        }
      }
      const format = request.url.searchParams.get('format') === 'csv' ? 'csv' : 'xlsx'
      const code = api.companies.find((company) => company.id === companyId)?.code ?? 'X'
      const period =
        filters.from.endsWith('-01') && filters.to.slice(0, 7) === filters.from.slice(0, 7)
          ? filters.from.slice(0, 7)
          : `${filters.from}_${filters.to}`
      const name = { recap: 'rekap', daily: 'harian', events: 'kejadian' }[view]
      return {
        body: Buffer.from(format === 'csv' ? '﻿nama\n' : 'PK'),
        headers: {
          'Content-Type':
            format === 'csv'
              ? 'text/csv; charset=utf-8'
              : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="absensi-${name}-${code}-${period}.${format}"`,
        },
      }
    }),
  )

  api.on('POST', '/api/v1/attendance/employees/:id/days/:date/clock-out', (request) =>
    api.requireTenant(request, 'attendance.event.manage', (companyId) => {
      const employee = employeesOf(companyId).find((item) => item.id === request.params.id)
      if (!employee) return problemResponse(404, 'NOT_FOUND')
      const date = request.params.date ?? ''
      const today = jakartaToday()
      const before = employeeDayDetail(employee.id, date, today, api.hrClockOuts)
      if (before.day.status !== 'incomplete') return problemResponse(409, 'DAY_NOT_INCOMPLETE')
      const input = request.body as HrClockOutRequest
      const firstIn = before.day.firstInAt
      const event = hrClockOutEventFixture(employee.id, date, input.time, input.reason)
      if (firstIn && event.occurredAt <= firstIn) {
        return fieldProblem('CLOCK_OUT_TIME_INVALID', 'time')
      }
      api.hrClockOuts.set(`${employee.id}:${date}`, event)
      const after = employeeDayDetail(employee.id, date, today, api.hrClockOuts)
      return { status: 201, json: { event, day: after.day } satisfies HrClockOutResult }
    }),
  )
}
