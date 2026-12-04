import type {
  CreateLeaveAdjustment,
  CreateLeaveBulkGrant,
  Employee,
  HrCancelLeaveRequest,
  LeaveAdjustmentResult,
  LeaveBalance,
  LeaveBalanceImport,
  LeaveBalanceImportRowList,
  LeaveBalanceOverviewPage,
  LeaveBulkGrantPreview,
  LeaveBulkGrantPreviewInput,
  LeaveBulkGrantResult,
  LeaveLedgerListPage,
  LeavePreview,
  LeavePreviewInput,
  LeaveRequestDetail,
  LeaveRequestPage,
  MyLeaveBalanceList,
  RecordLeaveRequest,
  StartLeaveBalanceImportRequest,
} from '../../src/api/generated/model'
import {
  balanceImportFixture,
  balanceOverviewFixture,
  bulkPreviewFixture,
  invalidImportRowFixture,
  ledgerRowsFixture,
} from '../../src/test/fixtures/leave-manage'
import { annualBalanceFixture, annualRef, leaveRequestOf } from '../../src/test/fixtures/leave-mine'
import type { MockApi, MockResponse } from './api'
import { problemResponse } from './api'
import { jakartaToday } from './mock-days'
import { dewiApprovedLeave, previewOf } from './mock-leave-requests'

/** An adjustment HR made in the mock (LEV-08). */
export interface MockLeaveAdjustment {
  employeeId: string
  body: CreateLeaveAdjustment
}

/**
 * HR leave administration (LEV-08): the Saldo, Pengajuan and Mutasi views, an employee's
 * balances, adjustments, bulk grants, the opening-balance import (checked on the first poll),
 * recording leave for an employee, HR cancellation and the exports.
 */
export function registerLeaveAdmin(api: MockApi): void {
  const employeesOf = (companyId: string): Employee[] => api.employees.get(companyId) ?? []
  const adjusted = (employeeId: string) =>
    api.leaveAdjustments
      .filter((item) => item.employeeId === employeeId)
      .reduce((sum, item) => sum + item.body.days, 0)
  const balanceOf = (employeeId: string, today: string): LeaveBalance => {
    const extra = adjusted(employeeId)
    const base = annualBalanceFixture(today)
    return {
      ...base,
      adjusted: extra,
      balance: base.balance + extra,
      available: base.available + extra,
    }
  }

  api.on('GET', '/api/v1/leave/balances', (request) =>
    api.requireTenant(request, 'leave.balance.read', (companyId) => {
      const params = request.url.searchParams
      const today = jakartaToday()
      const rows = balanceOverviewFixture(employeesOf(companyId), today, {
        ended: params.get('employmentStatus') === 'ended',
        departmentId: params.get('departmentId') ?? undefined,
        q: params.get('q') ?? undefined,
      }).map((row) => ({
        ...row,
        balance: { ...row.balance, ...pick(balanceOf(row.employee.id, today)) },
      }))
      return {
        json: {
          data: rows,
          leaveType: annualRef,
          nextCursor: null,
        } satisfies LeaveBalanceOverviewPage,
      }
    }),
  )

  api.on('GET', '/api/v1/leave-requests', (request) =>
    api.requireTenant(request, 'leave.record.read', (companyId) => {
      const params = request.url.searchParams
      const from = params.get('from') ?? ''
      const to = params.get('to') ?? '9999-12-31'
      const status = params.get('status')
      const origin = params.get('origin')
      const employeeId = params.get('employeeId')
      const data = api.leaveRequests
        .filter((leave) => leave.companyId === companyId)
        .map((leave) => leaveRequestOf(leave.detail))
        .filter(
          (row) =>
            row.endDate >= from &&
            row.startDate <= to &&
            (!status || row.status === status) &&
            (!origin || row.origin === origin) &&
            (!employeeId || row.employee.id === employeeId),
        )
      return { json: { data, nextCursor: null } satisfies LeaveRequestPage }
    }),
  )

  api.on('GET', '/api/v1/leave/ledger', (request) =>
    api.requireTenant(request, 'leave.balance.read', (companyId) => ({
      json: {
        data: ledgerRowsFixture(employeesOf(companyId), jakartaToday()),
        nextCursor: null,
      } satisfies LeaveLedgerListPage,
    })),
  )

  api.on('GET', '/api/v1/leave/employees/:id/balances', (request) =>
    api.requireTenant(request, 'leave.balance.read', (companyId) => {
      const employee = employeesOf(companyId).find((item) => item.id === request.params.id)
      if (!employee) return problemResponse(404, 'NOT_FOUND')
      return { json: [balanceOf(employee.id, jakartaToday())] satisfies MyLeaveBalanceList }
    }),
  )

  api.on('POST', '/api/v1/leave/employees/:id/adjustments', (request) =>
    api.requireTenant(request, 'leave.balance.adjust', (companyId) => {
      const employee = employeesOf(companyId).find((item) => item.id === request.params.id)
      if (!employee) return problemResponse(404, 'NOT_FOUND')
      const body = request.body as CreateLeaveAdjustment
      api.leaveAdjustments.push({ employeeId: employee.id, body })
      const today = jakartaToday()
      return {
        status: 201,
        json: {
          balance: balanceOf(employee.id, today),
          entry: {
            id: `01938000-0000-7000-8000-f${String(Date.now()).slice(-11)}`,
            employeeId: employee.id,
            leaveTypeId: body.leaveTypeId,
            period: { start: `${today.slice(0, 4)}-01-01`, end: `${today.slice(0, 4)}-12-31` },
            entryType: 'adjustment',
            reasonCode: body.reasonCode,
            days: body.days,
            effectiveDate: today,
            note: body.note,
            createdAt: new Date().toISOString(),
          },
        } satisfies LeaveAdjustmentResult,
      }
    }),
  )

  api.on('POST', '/api/v1/leave/bulk-grants/preview', (request) =>
    api.requireTenant(request, 'leave.balance.adjust', (companyId) => ({
      json: bulkPreviewFixture(
        employeesOf(companyId),
        request.body as LeaveBulkGrantPreviewInput,
      ) satisfies LeaveBulkGrantPreview,
    })),
  )
  api.on('POST', '/api/v1/leave/bulk-grants', (request) =>
    api.requireTenant(request, 'leave.balance.adjust', (companyId) => {
      const preview = bulkPreviewFixture(
        employeesOf(companyId),
        request.body as CreateLeaveBulkGrant,
      )
      return {
        status: 201,
        json: {
          id: `01938000-0000-7000-8000-b${String(Date.now()).slice(-11)}`,
          granted: preview.granted,
          skipped: preview.skipped,
        } satisfies LeaveBulkGrantResult,
      }
    }),
  )

  const file = (name: string, type: string): MockResponse => ({
    body: Buffer.from(type.startsWith('text/csv') ? 'nomor_pegawai,kode_cuti,saldo\n' : 'PK'),
    headers: { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${name}"` },
  })
  api.on('GET', '/api/v1/leave-balance-imports/template', (request) =>
    api.requireTenant(request, 'leave.balance.adjust', () =>
      request.url.searchParams.get('format') === 'csv'
        ? file('templat-saldo-awal.csv', 'text/csv')
        : file(
            'templat-saldo-awal.xlsx',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          ),
    ),
  )
  api.on('POST', '/api/v1/leave-balance-imports', (request) =>
    api.requireTenant(request, 'leave.balance.adjust', () => {
      const body = request.body as StartLeaveBalanceImportRequest
      api.leaveBalanceImport = balanceImportFixture('validating', { fileId: body.fileId })
      return { status: 201, json: api.leaveBalanceImport }
    }),
  )
  api.on('GET', '/api/v1/leave-balance-imports/:id', (request) =>
    api.requireTenant(request, 'leave.balance.adjust', () => {
      const current = api.leaveBalanceImport
      if (!current || current.id !== request.params.id) return problemResponse(404, 'NOT_FOUND')
      // The check finishes on the next poll; so does the import.
      const shown = current
      if (current.status === 'validating') {
        api.leaveBalanceImport = balanceImportFixture('validated', { fileId: current.fileId })
      } else if (current.status === 'importing') {
        api.leaveBalanceImport = balanceImportFixture('completed', { fileId: current.fileId })
      }
      return { json: shown satisfies LeaveBalanceImport }
    }),
  )
  api.on('GET', '/api/v1/leave-balance-imports/:id/rows', (request) =>
    api.requireTenant(request, 'leave.balance.adjust', () => ({
      json: {
        data: [invalidImportRowFixture()],
        nextCursor: null,
      } satisfies LeaveBalanceImportRowList,
    })),
  )
  api.on('POST', '/api/v1/leave-balance-imports/:id/confirm', (request) =>
    api.requireTenant(request, 'leave.balance.adjust', () => {
      const current = api.leaveBalanceImport
      if (!current) return problemResponse(404, 'NOT_FOUND')
      api.leaveBalanceImport = balanceImportFixture('importing', { fileId: current.fileId })
      return { json: api.leaveBalanceImport satisfies LeaveBalanceImport }
    }),
  )
  api.on('POST', '/api/v1/leave-balance-imports/:id/cancel', (request) =>
    api.requireTenant(request, 'leave.balance.adjust', () => {
      const current = api.leaveBalanceImport
      if (!current) return problemResponse(404, 'NOT_FOUND')
      api.leaveBalanceImport = balanceImportFixture('cancelled', { fileId: current.fileId })
      return { json: api.leaveBalanceImport satisfies LeaveBalanceImport }
    }),
  )
  api.on('GET', '/api/v1/leave-balance-imports/:id/error-report', (request) =>
    api.requireTenant(request, 'leave.balance.adjust', () =>
      file('laporan-kesalahan-saldo-awal.csv', 'text/csv'),
    ),
  )

  api.on('POST', '/api/v1/leave/employees/:id/leave-requests', (request) =>
    api.requireTenant(request, 'leave.request.manage', (companyId) => {
      const employee = employeesOf(companyId).find((item) => item.id === request.params.id)
      if (!employee) return problemResponse(404, 'NOT_FOUND')
      const body = request.body as RecordLeaveRequest
      const type = (api.leave.get(companyId)?.types ?? []).find(
        (candidate) => candidate.id === body.leaveTypeId,
      )
      const id = `01938000-0000-7000-8000-${String(Date.now()).slice(-12)}`
      const detail: LeaveRequestDetail = {
        ...dewiApprovedLeave(),
        id,
        employee: { id: employee.id, fullName: employee.person.fullName },
        leaveType: type
          ? {
              id: type.id,
              code: type.code,
              name: type.name,
              color: type.color,
              category: type.category,
            }
          : annualRef,
        startDate: body.startDate,
        endDate: body.endDate,
        halfDayPart: body.halfDayPart ?? null,
        daysCount: 1,
        reason: body.reason,
        status: 'approved',
        origin: 'hr',
        approval: null,
        decisionNote: body.hrNote,
        decidedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        days: [],
        periods: [],
      }
      const recorded = { companyId, userId: employee.person.id, detail }
      api.leaveRequests.push(recorded)
      return { status: 201, json: api.leaveRequestView(recorded) }
    }),
  )

  api.on('POST', '/api/v1/leave/employees/:id/leave-requests/preview', (request) =>
    api.requireTenant(request, 'leave.request.manage', (companyId) => {
      const employee = employeesOf(companyId).find((item) => item.id === request.params.id)
      if (!employee) return problemResponse(404, 'NOT_FOUND')
      const input = request.body as LeavePreviewInput
      const type = (api.leave.get(companyId)?.types ?? []).find(
        (candidate) => candidate.id === input.leaveTypeId,
      )
      if (!type) return problemResponse(422, 'LEAVE_TYPE_UNAVAILABLE')
      // HR records without the notice, backdating and attachment rules (LEV-08).
      const preview = previewOf(type, input)
      return {
        json: {
          ...preview,
          attachment: { ...preview.attachment, required: false },
        } satisfies LeavePreview,
      }
    }),
  )

  api.on('POST', '/api/v1/leave-requests/:id/hr-cancel', (request) =>
    api.requireTenant(request, 'leave.request.manage', (companyId) => {
      const leave = api.leaveRequests.find(
        (item) => item.companyId === companyId && item.detail.id === request.params.id,
      )
      if (!leave) return problemResponse(404, 'NOT_FOUND')
      const body = request.body as HrCancelLeaveRequest
      leave.detail.status = 'cancelled'
      leave.detail.cancelKind = 'hr'
      leave.detail.cancelReason = body.reason
      leave.detail.cancelledAt = new Date().toISOString()
      return { json: api.leaveRequestView(leave) }
    }),
  )

  api.on('GET', '/api/v1/leave/reports/:view/export', (request) =>
    api.requireTenant(request, 'leave.report.export', () => {
      const format = request.url.searchParams.get('format') === 'csv' ? 'csv' : 'xlsx'
      return file(
        `cuti-${request.params.view === 'balances' ? 'saldo' : request.params.view === 'requests' ? 'pengajuan' : 'mutasi'}-DF.${format}`,
        format === 'csv'
          ? 'text/csv'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      )
    }),
  )
}

/** The numbers an adjustment changes. */
function pick(balance: LeaveBalance) {
  return { adjusted: balance.adjusted, balance: balance.balance, available: balance.available }
}
