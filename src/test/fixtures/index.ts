/*
 * Shared API test data, typed with the generated models so it follows the contract. Used by the
 * MSW handlers (unit tests) and by the Playwright API mock (e2e). Relative imports only: the e2e
 * project has no `@/` alias.
 */
import {
  type Branding,
  type GroupRoleAssignment,
  type GroupSettings,
  type MeCompany,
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
  df: '01938000-0000-7000-8000-0000000000d1',
  df18: '01938000-0000-7000-8000-0000000000d2',
  dft: '01938000-0000-7000-8000-0000000000d3',
} as const

/** Permissions of the company_admin system role (IAM-05). */
export const companyAdminPermissions: PermissionCode[] = [
  'org.company.read',
  'iam.role.read',
  'iam.role_assignment.read',
  'iam.role_assignment.manage',
  'platform.audit_log.read',
]

/** Permissions of the hr_admin system role (IAM-05). */
export const hrAdminPermissions: PermissionCode[] = [
  'org.company.read',
  'iam.role.read',
  'iam.role_assignment.read',
]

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
  return { id, code, displayName, brandColor, status: 'active', roles, permissions }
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
    },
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
    },
    groupRoles: [],
    groupPermissions: [],
    companies: [
      company(ids.df, 'DF', 'Duta Firza', '#155dfc', ['hr_admin'], hrAdminPermissions),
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
  /** A user with no roles and no company yet. */
  employee: {
    user: {
      id: ids.employee,
      email: 'budi@example.test',
      fullName: 'Budi Santoso',
      locale: 'id',
      avatarUrl: null,
    },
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
  },
  companyAdmin: {
    id: ids.companyAdmin,
    email: 'siti@example.test',
    fullName: 'Siti Rahma',
    status: 'active',
  },
  employee: {
    id: ids.employee,
    email: 'budi@example.test',
    fullName: 'Budi Santoso',
    status: 'active',
  },
} satisfies Record<string, UserRef>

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
