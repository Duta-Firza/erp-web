/*
 * HR leave administration (LEV-08) for the MSW handlers and the Playwright API mock: the balance
 * overview of DF's employees, ledger rows, bulk grant previews and opening-balance imports, built
 * from employee records. Relative imports only.
 */
import type {
  Employee,
  LeaveAdminEmployee,
  LeaveBalanceImport,
  LeaveBalanceImportRow,
  LeaveBalanceOverviewRow,
  LeaveBulkGrantPreview,
  LeaveBulkGrantPreviewInput,
  LeaveLedgerListRow,
} from '../../api/generated/model'
import { annualBalanceFixture, annualRef } from './leave-mine'

export function leaveAdminEmployeeOf(employee: Employee): LeaveAdminEmployee {
  return {
    id: employee.id,
    employeeNo: employee.employeeNo,
    fullName: employee.person.fullName,
    department: employee.department,
    workLocation: employee.workLocation,
    employmentType: employee.employmentType,
    status: employee.status,
    joinDate: employee.joinDate,
    endDate: employee.endDate,
  }
}

/**
 * `GET /leave/balances`: annual leave for each employee in the year of `today`; ended employments
 * only with `ended`, as their final balance.
 */
export function balanceOverviewFixture(
  employees: readonly Employee[],
  today: string,
  filters: { ended?: boolean; departmentId?: string; q?: string } = {},
): LeaveBalanceOverviewRow[] {
  const text = filters.q?.toLowerCase()
  return employees
    .filter((employee) =>
      filters.ended ? employee.status === 'ended' : employee.status === 'active',
    )
    .filter((employee) => !filters.departmentId || employee.departmentId === filters.departmentId)
    .filter(
      (employee) =>
        !text ||
        employee.person.fullName.toLowerCase().includes(text) ||
        employee.employeeNo.toLowerCase().includes(text),
    )
    .sort((a, b) => a.person.fullName.localeCompare(b.person.fullName))
    .map((employee, index) => ({
      employee: leaveAdminEmployeeOf(employee),
      final: employee.status === 'ended',
      balance: annualBalanceFixture(today, {
        used: 4 + index,
        balance: 9 - index,
        available: 7 - index,
      }),
    }))
}

/** `GET /leave/ledger`: a grant on 1 January and a usage for each employee. */
export function ledgerRowsFixture(
  employees: readonly Employee[],
  today: string,
): LeaveLedgerListRow[] {
  const year = today.slice(0, 4)
  return employees
    .filter((employee) => employee.status === 'active')
    .flatMap((employee, index) => [
      {
        id: `01938000-0000-7000-8000-${String(100 + index).padStart(12, '0')}`,
        employee: {
          id: employee.id,
          employeeNo: employee.employeeNo,
          fullName: employee.person.fullName,
          department: employee.department,
        },
        leaveType: annualRef,
        period: { start: `${year}-01-01`, end: `${year}-12-31` },
        entryType: 'grant' as const,
        reasonCode: null,
        days: 12,
        effectiveDate: `${year}-01-01`,
        expiresOn: null,
        label: `Hak cuti tahunan ${year}`,
        note: null,
        leaveRequestId: null,
        bulkGrantId: null,
        balanceImportId: null,
        createdBy: null,
        createdAt: `${year}-01-01T00:05:00Z`,
      },
    ])
}

/** `POST /leave/bulk-grants/preview`: 12 days by policy, or the fixed days; ended people skipped. */
export function bulkPreviewFixture(
  employees: readonly Employee[],
  input: LeaveBulkGrantPreviewInput,
): LeaveBulkGrantPreview {
  const year = input.periodStart.slice(0, 4)
  const chosen = employees.filter(
    (employee) =>
      (!input.employeeIds || input.employeeIds.includes(employee.id)) &&
      (!input.departmentId || employee.departmentId === input.departmentId),
  )
  const items = chosen.map((employee) => {
    const ended = employee.status === 'ended'
    return {
      employeeId: employee.id,
      employeeNo: employee.employeeNo,
      fullName: employee.person.fullName,
      period: { start: `${year}-01-01`, end: `${year}-12-31` },
      days: ended ? null : input.mode === 'policy' ? 12 : (input.days ?? 0),
      skipReason: ended ? ('employment_ended' as const) : null,
    }
  })
  return {
    granted: items.filter((item) => item.skipReason === null).length,
    skipped: items.filter((item) => item.skipReason !== null).length,
    items,
  }
}

/** An opening-balance import in a status, with 3 rows of which 1 is invalid. */
export function balanceImportFixture(
  status: LeaveBalanceImport['status'],
  fields: Partial<LeaveBalanceImport> = {},
): LeaveBalanceImport {
  const done = status === 'completed'
  return {
    id: '01938000-0000-7000-8000-00000000e001',
    fileId: '01938000-0000-7000-8000-00000000e101',
    format: 'xlsx',
    status,
    totalRows: 3,
    validRows: 2,
    invalidRows: 1,
    processedRows: status === 'validating' ? 1 : 3,
    importedRows: done ? 2 : 0,
    skippedRows: 0,
    errorCode: null,
    errorDetail: null,
    createdAt: '2026-12-03T03:00:00Z',
    createdBy: null,
    confirmedAt: done ? '2026-12-03T03:01:00Z' : null,
    confirmedBy: null,
    completedAt: done ? '2026-12-03T03:02:00Z' : null,
    ...fields,
  }
}

/** The invalid row of `balanceImportFixture`: an unknown employee number. */
export function invalidImportRowFixture(): LeaveBalanceImportRow {
  return {
    id: '01938000-0000-7000-8000-00000000e201',
    rowNo: 4,
    status: 'invalid',
    employeeId: null,
    leaveTypeId: null,
    values: {
      nomor_pegawai: 'DF-999',
      kode_cuti: 'ANNUAL',
      saldo: '5',
      saldo_terbawa: null,
      terbawa_berlaku_sampai: null,
      catatan: null,
    },
    errors: [{ field: 'nomor_pegawai', code: 'employee_not_found' }],
  }
}
