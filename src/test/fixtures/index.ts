/*
 * Shared API test data, typed with the generated models so it follows the contract. Used by the
 * MSW handlers (unit tests) and by the Playwright API mock (e2e). Relative imports only: the e2e
 * project has no `@/` alias.
 */
import {
  type AuditLogEntry,
  type Branding,
  type Company,
  type CompanyAdmin,
  type CompanySummary,
  type GroupRoleAssignment,
  type GroupSettings,
  type GroupUser,
  type MeCompany,
  type MeMfa,
  type MeResponse,
  PermissionCode,
  type Problem,
  type RoleCode,
  type UserRef,
} from '../../api/generated/model'

export const ids = {
  superAdmin: '01938000-0000-7000-8000-000000000001',
  companyAdmin: '01938000-0000-7000-8000-000000000002',
  employee: '01938000-0000-7000-8000-000000000003',
  member: '01938000-0000-7000-8000-000000000004',
  df: '01938000-0000-7000-8000-0000000000d1',
  df18: '01938000-0000-7000-8000-0000000000d2',
  dft: '01938000-0000-7000-8000-0000000000d3',
} as const

/** Permissions of the company_admin system role (IAM-05). */
export const companyAdminPermissions: PermissionCode[] = [
  'org.company.read',
  'org.company_settings.read',
  'org.company_settings.update',
  'org.work_location.read',
  'org.work_location.manage',
  'org.department.read',
  'org.department.manage',
  'org.position.read',
  'org.position.manage',
  'people.employee.read',
  'people.employee.manage',
  'iam.role.read',
  'iam.role_assignment.read',
  'iam.role_assignment.manage',
  'iam.invitation.manage',
  'platform.audit_log.read',
  'people.directory.read',
  'attendance.holiday.read',
  'attendance.holiday.manage',
  'attendance.schedule.read',
  'attendance.schedule.manage',
  'attendance.policy.read',
  'attendance.policy.update',
  'attendance.day.recompute',
  'attendance.record.read',
  'attendance.report.read',
  'attendance.report.export',
  'attendance.event.manage',
  'approvals.flow.read',
  'approvals.flow.manage',
  'approvals.request.read',
  'approvals.request.manage',
  'leave.type.read',
  'leave.type.manage',
  'leave.balance.read',
  'leave.balance.adjust',
  'leave.record.read',
  'leave.request.manage',
  'leave.report.export',
]

/** Permissions of the hr_admin system role (IAM-05). */
export const hrAdminPermissions: PermissionCode[] = [
  'org.company.read',
  'org.company_settings.read',
  'org.work_location.read',
  'org.department.read',
  'org.position.read',
  'org.position.manage',
  'people.employee.read',
  'people.employee.manage',
  'iam.role.read',
  'iam.role_assignment.read',
  'iam.invitation.manage',
  'people.directory.read',
  'attendance.holiday.read',
  'attendance.holiday.manage',
  'attendance.schedule.read',
  'attendance.schedule.manage',
  'attendance.policy.read',
  'attendance.policy.update',
  'attendance.day.recompute',
  'attendance.record.read',
  'attendance.report.read',
  'attendance.report.export',
  'attendance.event.manage',
  'approvals.flow.read',
  'approvals.flow.manage',
  'approvals.request.read',
  'approvals.request.manage',
  'leave.type.read',
  'leave.type.manage',
  'leave.balance.read',
  'leave.balance.adjust',
  'leave.record.read',
  'leave.request.manage',
  'leave.report.export',
]

/**
 * Permissions of the implicit employee role (an active employment): the company settings and work
 * locations (ORG-04, ORG-07), the department tree and the directory (PPL-03), the holiday
 * calendar (ATT-01), clocking in (ATT-04) and asking for corrections (ATT-12).
 */
export const employeePermissions: PermissionCode[] = [
  'org.company_settings.read',
  'org.work_location.read',
  'org.department.read',
  'people.directory.read',
  'attendance.holiday.read',
  'attendance.event.create',
  'attendance.correction.create',
]

/** 2FA on, and this session passed it (OPS-05): the default for admin personas. */
export const mfaVerified = { enabled: true, required: true, setupRequired: false } satisfies MeMfa
/** No 2FA, and none required (OPS-05). */
export const mfaOff = { enabled: false, required: false, setupRequired: false } satisfies MeMfa

/** Every permission in the catalog (IAM-05), as the API lists it for a Group Super Admin. */
export const allPermissions: PermissionCode[] = Object.values(PermissionCode)

function company(
  id: string,
  code: string,
  displayName: string,
  brandColor: string | null,
  roles: RoleCode[],
  permissions: PermissionCode[],
): MeCompany {
  return {
    id,
    code,
    displayName,
    brandColor,
    logoUrl: null,
    status: 'active',
    roles,
    permissions,
    // APR-02: admins can approve (the overview permission); a plain employee here cannot.
    canApprove: permissions.includes('approvals.request.read'),
  }
}

export const meFixtures = {
  /** Group Super Admin: every permission, every company. */
  superAdmin: {
    user: {
      id: ids.superAdmin,
      email: 'admin@example.test',
      fullName: 'Admin Grup',
      locale: 'id',
      avatarUrl: null,
      phone: null,
      showPhoneInDirectory: false,
    },
    defaultCompanyId: null,
    mfa: mfaVerified,
    groupRoles: ['group_super_admin'],
    groupPermissions: allPermissions,
    companies: [
      company(ids.df, 'DF', 'Duta Firza', '#155dfc', [], allPermissions),
      company(ids.df18, 'DF18', 'Duta Firza 18', '#16a34a', [], allPermissions),
      company(ids.dft, 'DFT', 'Duta Firza Teknik', null, [], allPermissions),
    ],
  },
  /** Company Admin of DF18 who is also HR Admin in DF (the development seed). */
  companyAdmin: {
    user: {
      id: ids.companyAdmin,
      email: 'siti@example.test',
      fullName: 'Siti Rahma',
      locale: 'id',
      avatarUrl: null,
      phone: null,
      showPhoneInDirectory: false,
    },
    defaultCompanyId: null,
    mfa: mfaVerified,
    groupRoles: [],
    groupPermissions: [],
    companies: [
      // Siti also has an active employment in DF: the implicit employee role.
      company(
        ids.df,
        'DF',
        'Duta Firza',
        '#155dfc',
        ['hr_admin', 'employee'],
        [
          ...hrAdminPermissions,
          ...employeePermissions.filter((code) => !hrAdminPermissions.includes(code)),
        ],
      ),
      company(
        ids.df18,
        'DF18',
        'Duta Firza 18',
        '#16a34a',
        ['company_admin'],
        companyAdminPermissions,
      ),
    ],
  },
  /** A member of DF18 without any role (an employee once PPL-01 exists). */
  member: {
    user: {
      id: ids.member,
      email: 'rina@example.test',
      fullName: 'Rina Wulandari',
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
      company(ids.df18, 'DF18', 'Duta Firza 18', '#16a34a', ['employee'], employeePermissions),
    ],
  },
  /** A user with no roles and no company yet. */
  employee: {
    user: {
      id: ids.employee,
      email: 'budi@example.test',
      fullName: 'Budi Santoso',
      locale: 'id',
      avatarUrl: null,
      phone: null,
      showPhoneInDirectory: false,
    },
    defaultCompanyId: null,
    mfa: mfaOff,
    groupRoles: [],
    groupPermissions: [],
    companies: [],
  },
} satisfies Record<string, MeResponse>

/** An RFC 9457 problem document, as the API sends it. */
export function problem(status: number, code: string, detail = code): Problem {
  return {
    type: `/problems/${code.toLowerCase().replaceAll('_', '-')}`,
    title: code,
    status,
    code,
    detail,
    instance: '/api',
    requestId: '01938000-0000-7000-8000-00000000beef',
  }
}

export const brandingFixture: Branding = {
  groupName: 'Duta Firza Group',
  logoUrl: null,
  defaultLocale: 'id',
}

export const groupSettingsFixture: GroupSettings = {
  name: 'Duta Firza Group',
  logoFileId: null,
  logoUrl: null,
  defaultTimezone: 'Asia/Jakarta',
  defaultLocale: 'id',
  updatedAt: '2026-12-01T02:30:00Z',
  updatedBy: null,
}

/** Users of the group, as `/group/users` lists them. */
export const userFixtures = {
  superAdmin: {
    id: ids.superAdmin,
    email: 'admin@example.test',
    fullName: 'Admin Grup',
    status: 'active',
    lastLoginAt: '2026-12-02T01:00:00Z',
    mfa: 'enabled',
  },
  companyAdmin: {
    id: ids.companyAdmin,
    email: 'siti@example.test',
    fullName: 'Siti Rahma',
    status: 'active',
    lastLoginAt: '2026-12-02T01:00:00Z',
    mfa: 'enabled',
  },
  employee: {
    id: ids.employee,
    email: 'budi@example.test',
    fullName: 'Budi Santoso',
    status: 'active',
    lastLoginAt: '2026-12-02T01:00:00Z',
    mfa: 'off',
  },
  member: {
    id: ids.member,
    email: 'rina@example.test',
    fullName: 'Rina Wulandari',
    status: 'active',
    lastLoginAt: '2026-12-02T01:00:00Z',
    mfa: 'off',
  },
} satisfies Record<string, GroupUser>

/** A Group Super Admin role assignment. */
export function superAdminAssignment(user: UserRef, id: string): GroupRoleAssignment {
  return {
    id,
    roleCode: 'group_super_admin',
    user,
    createdAt: '2026-12-01T02:00:00Z',
    createdBy: null,
  }
}

function companyRecord(
  id: string,
  code: string,
  legalName: string,
  displayName: string,
  defaultTimezone: Company['defaultTimezone'],
  brandColor: string | null,
): Company {
  return {
    id,
    code,
    legalName,
    displayName,
    parentCompanyId: null,
    parent: null,
    children: [],
    brandColor,
    defaultTimezone,
    status: 'active',
    logoFileId: null,
    logoUrl: null,
    address: null,
    taxId: null,
    archivedAt: null,
    archivedBy: null,
    createdAt: '2026-12-01T02:00:00Z',
    createdBy: null,
    updatedAt: '2026-12-01T02:00:00Z',
    updatedBy: null,
  }
}

/** The development seed's companies: DF, DF18 and DFT (child of DF). */
export function companyFixtures(): Company[] {
  const df = {
    ...companyRecord(ids.df, 'DF', 'PT Duta Firza', 'Duta Firza', 'Asia/Jakarta', '#155DFC'),
    address: 'Jl. Contoh No. 1, Jakarta',
    taxId: '012345678901000',
  }
  const df18 = companyRecord(
    ids.df18,
    'DF18',
    'PT Duta Firza Delapan Belas',
    'Duta Firza 18',
    'Asia/Jakarta',
    '#16A34A',
  )
  const dft = companyRecord(
    ids.dft,
    'DFT',
    'PT Duta Firza Teknik',
    'Duta Firza Teknik',
    'Asia/Makassar',
    null,
  )
  const ref = (company: Company) => ({
    id: company.id,
    code: company.code,
    displayName: company.displayName,
    status: company.status,
  })
  return [
    { ...df, children: [ref(dft)] },
    df18,
    { ...dft, parentCompanyId: df.id, parent: ref(df) },
  ]
}

/** The list form of a company. */
export function companySummary(company: Company): CompanySummary {
  const {
    id,
    code,
    legalName,
    displayName,
    parentCompanyId,
    parent,
    brandColor,
    defaultTimezone,
    status,
    logoFileId,
    logoUrl,
  } = company
  return {
    id,
    code,
    legalName,
    displayName,
    parentCompanyId,
    parent,
    brandColor,
    defaultTimezone,
    status,
    logoFileId,
    logoUrl,
  }
}

/** A Company Admin assignment. */
export function companyAdmin(user: UserRef, assignmentId: string): CompanyAdmin {
  return { assignmentId, user, createdAt: '2026-12-01T03:00:00Z', createdBy: ids.superAdmin }
}

/** Audit entries (PLT-01), newest first: a company update, a group settings update, a login. */
export function auditFixtures(): AuditLogEntry[] {
  const admin = { id: ids.superAdmin, fullName: 'Admin Grup', email: 'admin@example.test' }
  const df18 = {
    id: ids.df18,
    code: 'DF18',
    displayName: 'Duta Firza 18',
    status: 'active' as const,
  }
  const base = {
    actorType: 'user' as const,
    actor: admin,
    metadata: null,
    requestId: '01938000-0000-7000-8000-00000000aaaa',
    ip: '203.0.113.7',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
  }
  return [
    {
      ...base,
      id: '01938000-0000-7000-8000-0000000a0003',
      occurredAt: '2026-12-02T02:30:00Z',
      company: df18,
      entityType: 'company',
      entityId: ids.df18,
      action: 'update',
      changes: {
        displayName: { from: 'Duta Firza 18', to: 'DF Delapan Belas' },
        taxId: { from: '[redacted]', to: '[redacted]' },
      },
    },
    {
      ...base,
      id: '01938000-0000-7000-8000-0000000a0002',
      occurredAt: '2026-12-01T09:00:00Z',
      company: null,
      entityType: 'group_settings',
      entityId: '1',
      action: 'update',
      changes: { defaultTimezone: { from: 'Asia/Jakarta', to: 'Asia/Makassar' } },
    },
    {
      ...base,
      id: '01938000-0000-7000-8000-0000000a0001',
      occurredAt: '2026-11-30T01:00:00Z',
      actorType: 'cli',
      actor: null,
      company: df18,
      entityType: 'role_assignment',
      entityId: '01938000-0000-7000-8000-0000000b0001',
      action: 'create',
      changes: { roleCode: 'company_admin', userId: ids.companyAdmin },
      metadata: { source: 'db:seed' },
    },
  ]
}
