/*
 * Employees (PPL-01) for the MSW handlers and the Playwright API mock. DF has a small reporting
 * line (Andi → Siti → Dewi) and one ended employment; Rina also works for DF18. Relative imports
 * only.
 */
import type {
  Employee,
  EmployeePosition,
  EmployeeSummary,
  MeResponse,
} from '../../api/generated/model'
import { departmentIds } from './departments'
import { employeePermissions, ids, mfaOff } from './index'
import { positionIds } from './positions'
import { workLocationIds } from './work-locations'

export const employeeIds = {
  andi: '01938000-0000-7000-8000-0000000040a1',
  siti: '01938000-0000-7000-8000-0000000040a2',
  dewi: '01938000-0000-7000-8000-0000000040a3',
  joko: '01938000-0000-7000-8000-0000000040a4',
  rinaDf18: '01938000-0000-7000-8000-0000000040b1',
} as const

export const personIds = {
  andi: '01938000-0000-7000-8000-000000000011',
  dewi: '01938000-0000-7000-8000-000000000013',
  joko: '01938000-0000-7000-8000-000000000014',
} as const

/** Andi manages Siti (and, through her, Dewi) in DF, with no admin role (ATT-09). */
export const andiAccount: MeResponse = {
  user: {
    id: personIds.andi,
    email: 'andi@example.test',
    fullName: 'Andi Wijaya',
    locale: 'id',
    avatarUrl: null,
    phone: null,
    showPhoneInDirectory: false,
  },
  defaultCompanyId: null,
  mfa: mfaOff,
  groupRoles: [],
  groupPermissions: [],
  companies: [
    {
      id: ids.df,
      code: 'DF',
      displayName: 'Duta Firza',
      brandColor: '#155dfc',
      logoUrl: null,
      status: 'active',
      roles: ['employee'],
      permissions: employeePermissions,
      // Andi has direct reports (APR-02).
      canApprove: true,
    },
  ],
}

/** Dewi only works for DF, with no role: ending her employment removes DF from her /me. */
export const dewiAccount: MeResponse = {
  user: {
    id: personIds.dewi,
    email: 'dewi@example.test',
    fullName: 'Dewi Lestari',
    locale: 'id',
    avatarUrl: null,
    phone: null,
    showPhoneInDirectory: false,
  },
  defaultCompanyId: null,
  mfa: mfaOff,
  groupRoles: [],
  groupPermissions: [],
  companies: [
    {
      id: ids.df,
      code: 'DF',
      displayName: 'Duta Firza',
      brandColor: '#155dfc',
      logoUrl: null,
      status: 'active',
      roles: ['employee'],
      permissions: employeePermissions,
      canApprove: false,
    },
  ],
}

const audit = {
  createdAt: '2026-12-01T02:00:00Z',
  createdBy: null,
  updatedAt: '2026-12-01T02:00:00Z',
  updatedBy: null,
}

function held(
  id: string,
  position: { id: string; code: string; title: string },
  isPrimary: boolean,
  startDate: string,
  endDate: string | null = null,
): EmployeePosition {
  return {
    id,
    positionId: position.id,
    position: { ...position, archived: false },
    isPrimary,
    startDate,
    endDate,
    active: endDate === null,
  }
}

const positions = {
  director: { id: positionIds.director, code: 'DIR', title: 'Direktur Utama' },
  hrManager: { id: positionIds.hrManager, code: 'HR-MGR', title: 'Manajer HR' },
  accountant: { id: positionIds.accountant, code: 'ACC-STF', title: 'Staf Akuntansi' },
  operator: { id: positionIds.operator, code: 'OPR', title: 'Operator Produksi' },
}

/** Employees by company ID. A fresh copy each call. */
export function employeeFixtures(): Map<string, Employee[]> {
  const jakarta = {
    id: workLocationIds.jakarta,
    code: 'JKT-HQ',
    name: 'Kantor Pusat Jakarta',
    archived: false,
  }
  const andi: Employee = {
    id: employeeIds.andi,
    employeeNo: 'DF-001',
    status: 'active',
    employmentType: 'permanent',
    workArrangement: 'office',
    person: {
      id: personIds.andi,
      email: 'andi@example.test',
      fullName: 'Andi Wijaya',
      phone: '0812 1111 2222',
      avatarUrl: null,
      accountStatus: 'active',
    },
    personDataEditable: false,
    departmentId: departmentIds.board,
    department: { id: departmentIds.board, code: 'DIR', name: 'Direksi', archived: false },
    managerEmployeeId: null,
    manager: null,
    workLocationId: jakarta.id,
    workLocation: jakarta,
    joinDate: '2020-01-06',
    contractEndDate: null,
    endDate: null,
    endReason: null,
    positions: [held('ep-a1', positions.director, true, '2020-01-06')],
    // Every fixture person has signed in before (IAM-03).
    accountStatus: 'active',
    invitation: null,
    ...audit,
  }
  const siti: Employee = {
    ...andi,
    id: employeeIds.siti,
    employeeNo: 'DF-002',
    workArrangement: 'hybrid',
    person: {
      id: ids.companyAdmin,
      email: 'siti@example.test',
      fullName: 'Siti Rahma',
      phone: null,
      avatarUrl: null,
      accountStatus: 'active',
    },
    personDataEditable: false,
    departmentId: departmentIds.finance,
    department: { id: departmentIds.finance, code: 'FIN', name: 'Keuangan', archived: false },
    managerEmployeeId: andi.id,
    manager: { id: andi.id, employeeNo: 'DF-001', fullName: 'Andi Wijaya', status: 'active' },
    joinDate: '2022-03-01',
    positions: [held('ep-a2', positions.hrManager, true, '2022-03-01')],
  }
  const dewi: Employee = {
    ...andi,
    id: employeeIds.dewi,
    employeeNo: 'DF-003',
    employmentType: 'contract',
    person: { ...dewiAccount.user, phone: null, accountStatus: 'active' },
    personDataEditable: true,
    departmentId: departmentIds.accounting,
    department: { id: departmentIds.accounting, code: 'ACC', name: 'Akuntansi', archived: false },
    managerEmployeeId: siti.id,
    manager: { id: siti.id, employeeNo: 'DF-002', fullName: 'Siti Rahma', status: 'active' },
    joinDate: '2025-07-01',
    contractEndDate: '2027-06-30',
    positions: [held('ep-a3', positions.accountant, true, '2025-07-01')],
  }
  const joko: Employee = {
    ...andi,
    id: employeeIds.joko,
    employeeNo: 'DF-004',
    status: 'ended',
    workArrangement: 'field',
    person: {
      id: personIds.joko,
      email: 'joko@example.test',
      fullName: 'Joko Susilo',
      phone: null,
      avatarUrl: null,
      accountStatus: 'active',
    },
    personDataEditable: false,
    departmentId: departmentIds.production,
    department: { id: departmentIds.production, code: 'PRD', name: 'Produksi', archived: false },
    managerEmployeeId: andi.id,
    manager: { id: andi.id, employeeNo: 'DF-001', fullName: 'Andi Wijaya', status: 'active' },
    joinDate: '2021-05-10',
    endDate: '2026-10-31',
    endReason: 'resigned',
    positions: [held('ep-a4', positions.operator, true, '2021-05-10', '2026-10-31')],
  }
  const rina: Employee = {
    ...andi,
    id: employeeIds.rinaDf18,
    employeeNo: 'DF18-001',
    person: {
      id: ids.member,
      email: 'rina@example.test',
      fullName: 'Rina Wulandari',
      phone: null,
      avatarUrl: null,
      accountStatus: 'active',
    },
    departmentId: departmentIds.general,
    department: { id: departmentIds.general, code: 'GEN', name: 'Umum', archived: false },
    workLocationId: null,
    workLocation: null,
    joinDate: '2024-02-01',
    positions: [],
  }
  return new Map([
    [ids.df, [andi, siti, dewi, joko]],
    [ids.df18, [rina]],
  ])
}

/** The list row of an employee, as `GET /employees` returns it. */
export function employeeSummary(employee: Employee): EmployeeSummary {
  const primary = employee.positions.find((position) => position.active && position.isPrimary)
  return {
    id: employee.id,
    employeeNo: employee.employeeNo,
    status: employee.status,
    employmentType: employee.employmentType,
    workArrangement: employee.workArrangement,
    person: {
      id: employee.person.id,
      email: employee.person.email,
      fullName: employee.person.fullName,
      avatarUrl: employee.person.avatarUrl,
    },
    department: employee.department,
    primaryPosition: primary?.position ?? null,
    joinDate: employee.joinDate,
    endDate: employee.endDate,
    accountStatus: employee.accountStatus,
    invitation: employee.invitation,
  }
}
