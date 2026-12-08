import type {
  GroupUser,
  GroupUserCompany,
  GroupUserDetail,
  MySession,
  MySessionList,
  RevokedSessions,
  UserList,
  UserSession,
} from '../../src/api/generated/model'
import { type MockApi, problemResponse } from './api'

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()

/** The signed-in user's sessions: this browser, a phone and an unknown device. */
export function defaultSessions(): MySession[] {
  return [
    {
      id: '01938000-0000-7000-8000-00000000c001',
      current: true,
      device: { label: 'Chrome · macOS', browser: 'Chrome', os: 'macOS', kind: 'desktop' },
      ip: '203.0.113.10',
      createdAt: minutesAgo(600),
      lastSeenAt: minutesAgo(1),
    },
    {
      id: '01938000-0000-7000-8000-00000000c002',
      current: false,
      device: { label: 'Safari · iOS', browser: 'Safari', os: 'iOS', kind: 'mobile' },
      ip: '198.51.100.24',
      createdAt: minutesAgo(3000),
      lastSeenAt: minutesAgo(90),
    },
    {
      id: '01938000-0000-7000-8000-00000000c003',
      current: false,
      device: { label: null, browser: null, os: null, kind: 'unknown' },
      ip: null,
      createdAt: minutesAgo(9000),
      lastSeenAt: minutesAgo(4000),
    },
  ]
}

/**
 * Sessions and devices (IAM-04): the user's own sessions, and the group user list, detail,
 * revoke-all, disable and enable for super admins. A disabled account cannot sign in (see the login
 * handler) and shows as "disabled" on its employee records.
 */
export function registerSessions(api: MockApi): void {
  api.on('GET', '/api/v1/me/sessions', () => {
    if (!api.me) return problemResponse(401, 'UNAUTHENTICATED')
    return { json: { data: api.mySessions } satisfies MySessionList }
  })
  api.on('POST', '/api/v1/me/sessions/:id/revoke', ({ params }) => {
    if (!api.me) return problemResponse(401, 'UNAUTHENTICATED')
    const session = api.mySessions.find((candidate) => candidate.id === params.id)
    if (!session) return problemResponse(404, 'NOT_FOUND')
    if (session.current) return problemResponse(422, 'CURRENT_SESSION')
    api.mySessions = api.mySessions.filter((candidate) => candidate.id !== params.id)
    return { status: 204 }
  })
  api.on('POST', '/api/v1/me/sessions/revoke-others', () => {
    if (!api.me) return problemResponse(401, 'UNAUTHENTICATED')
    const revoked = api.mySessions.filter((session) => !session.current).length
    api.mySessions = api.mySessions.filter((session) => session.current)
    return { json: { revoked } satisfies RevokedSessions }
  })

  const sessionsOf = (userId: string): UserSession[] =>
    userId === api.me?.user.id
      ? api.mySessions.map(({ current: _current, ...session }) => session)
      : (api.userSessions.get(userId) ?? [])
  const detailOf = (user: GroupUser): GroupUserDetail => {
    const account = api.accounts[user.email]
    const companies: GroupUserCompany[] = api.companies.flatMap((company) => {
      const employee = (api.employees.get(company.id) ?? []).find(
        (candidate) => candidate.person.id === user.id && candidate.status === 'active',
      )
      const roles = (api.companyRoles.get(company.id) ?? [])
        .find((member) => member.user.id === user.id)
        ?.roles.map((role) => role.roleCode)
      if (!employee && !roles?.length) return []
      return [
        {
          company: {
            id: company.id,
            code: company.code,
            displayName: company.displayName,
            status: company.status,
          },
          roles: roles ?? [],
          employment: employee
            ? {
                id: employee.id,
                employeeNo: employee.employeeNo,
                joinDate: employee.joinDate,
                endDate: employee.endDate,
                departmentName: employee.department?.name ?? null,
                primaryPositionTitle:
                  employee.positions.find((held) => held.active && held.isPrimary)?.position
                    .title ?? null,
              }
            : null,
        },
      ]
    })
    const { mfa, ...listed } = user
    const isGroupAdmin = api.groupAdmins.some((admin) => admin.user.id === user.id)
    const activeAdmins = api.groupAdmins.filter((admin) => admin.user.status === 'active')
    return {
      ...listed,
      mfa: {
        enabled: mfa === 'enabled',
        required: mfa === 'required_missing' || isGroupAdmin || Boolean(account?.mfa.required),
        enabledAt: mfa === 'enabled' ? '2026-12-01T03:00:00Z' : null,
        viewerIsLastSuperAdmin:
          activeAdmins.length === 1 && activeAdmins[0]?.user.id === api.me?.user.id,
      },
      avatarUrl: account?.user.avatarUrl ?? null,
      phone: account?.user.phone ?? null,
      locale: account?.user.locale ?? 'id',
      createdAt: '2026-11-01T02:00:00Z',
      groupRoles: api.groupAdmins.some((admin) => admin.user.id === user.id)
        ? ['group_super_admin']
        : [],
      companies,
      sessions: sessionsOf(user.id),
    }
  }
  /** Mirrors the account status on the person's employee records (IAM-04: "Nonaktif"). */
  const syncEmployees = (user: GroupUser) => {
    for (const list of api.employees.values()) {
      for (const employee of list) {
        if (employee.person.id !== user.id) continue
        employee.person = { ...employee.person, accountStatus: user.status }
        employee.accountStatus = user.status === 'disabled' ? 'disabled' : 'active'
      }
    }
  }

  api.on('GET', '/api/v1/group/users', ({ url }) =>
    api.requireGroup('iam.user.read', () => {
      const query = (url.searchParams.get('query') ?? '').toLowerCase()
      const status = url.searchParams.get('status')
      const mfa = url.searchParams.get('mfa')
      const data = api.users
        .filter(
          (user) =>
            (user.fullName.toLowerCase().includes(query) ||
              user.email.toLowerCase().includes(query)) &&
            (!status || user.status === status) &&
            // OPS-05: `?mfa=required_missing`.
            (!mfa || user.mfa === mfa),
        )
        .sort((a, b) => a.fullName.localeCompare(b.fullName))
      return { json: { data, nextCursor: null } satisfies UserList }
    }),
  )
  api.on('GET', '/api/v1/group/users/:id', ({ params }) =>
    api.requireGroup('iam.user.read', () => {
      const user = api.users.find((candidate) => candidate.id === params.id)
      return user
        ? { json: detailOf(user) satisfies GroupUserDetail }
        : problemResponse(404, 'NOT_FOUND')
    }),
  )
  api.on('POST', '/api/v1/group/users/:id/sessions/revoke', ({ params }) =>
    api.requireGroup('iam.user.manage', () => {
      const user = api.users.find((candidate) => candidate.id === params.id)
      if (!user) return problemResponse(404, 'NOT_FOUND')
      const revoked = sessionsOf(user.id).length
      api.userSessions.set(user.id, [])
      if (user.id === api.me?.user.id) api.me = null
      return { json: { revoked } satisfies RevokedSessions }
    }),
  )
  api.on('POST', '/api/v1/group/users/:id/disable', ({ params }) =>
    api.requireGroup('iam.user.manage', () => {
      const index = api.users.findIndex((candidate) => candidate.id === params.id)
      const user = api.users[index]
      if (!user) return problemResponse(404, 'NOT_FOUND')
      if (user.id === api.me?.user.id) return problemResponse(422, 'CANNOT_DISABLE_SELF')
      const activeAdmins = api.groupAdmins.filter((admin) =>
        api.users.some(
          (candidate) => candidate.id === admin.user.id && candidate.status === 'active',
        ),
      )
      if (activeAdmins.length === 1 && activeAdmins[0]?.user.id === user.id) {
        return problemResponse(422, 'LAST_SUPER_ADMIN')
      }
      const disabled: GroupUser = { ...user, status: 'disabled' }
      api.users[index] = disabled
      api.userSessions.set(user.id, [])
      syncEmployees(disabled)
      return { json: detailOf(disabled) satisfies GroupUserDetail }
    }),
  )
  api.on('POST', '/api/v1/group/users/:id/enable', ({ params }) =>
    api.requireGroup('iam.user.manage', () => {
      const index = api.users.findIndex((candidate) => candidate.id === params.id)
      const user = api.users[index]
      if (!user) return problemResponse(404, 'NOT_FOUND')
      const enabled: GroupUser = { ...user, status: 'active' }
      api.users[index] = enabled
      syncEmployees(enabled)
      return { json: detailOf(enabled) satisfies GroupUserDetail }
    }),
  )
}
