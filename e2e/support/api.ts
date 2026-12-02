import type { BrowserContext, Request, Route } from '@playwright/test'
import type {
  ArchiveCompanyRequest,
  AssignCompanyAdminRequest,
  Branding,
  Company,
  CompanyAdmin,
  CompanyAdminList,
  CompanyList,
  CreateCompanyRequest,
  CreateGroupRoleAssignmentRequest,
  GroupRoleAssignment,
  GroupRoleAssignmentList,
  GroupSettings,
  LoginRequest,
  LoginResponse,
  MeResponse,
  UpdateCompanyRequest,
  UpdateGroupSettingsRequest,
  UserList,
  UserRef,
} from '../../src/api/generated/model'
import {
  companyAdmin,
  companyAdminPermissions,
  companyFixtures,
  companySummary,
  groupSettingsFixture,
  ids,
  meFixtures,
  problem,
  superAdminAssignment,
  userFixtures,
} from '../../src/test/fixtures'

/*
 * A mock of the erp-api for Playwright. CI runs the e2e suite without a real API, so every
 * `/api/...` request of the page is answered here, with bodies typed by the generated client.
 * Tests change the state (`api.me`, `api.signOut()`) or add handlers (`api.on(...)`); a handler
 * added later wins over an earlier one for the same route. Unknown endpoints answer 404.
 */

export interface MockResponse {
  status?: number
  json?: unknown
  headers?: Record<string, string>
}

export interface MockRequest {
  request: Request
  url: URL
  params: Record<string, string>
  /** The parsed JSON body, if any. */
  body: unknown
}

export type MockHandler = (request: MockRequest) => MockResponse | Promise<MockResponse>

interface RegisteredHandler {
  method: string
  pattern: RegExp
  keys: string[]
  handler: MockHandler
}

/** The password every mock account accepts. */
export const MOCK_PASSWORD = 'rahasia-123'

export function problemResponse(
  status: number,
  code: string,
  headers?: Record<string, string>,
): MockResponse {
  return { status, json: problem(status, code), headers }
}

function compile(path: string): { pattern: RegExp; keys: string[] } {
  const keys: string[] = []
  const source = path.replace(/:([A-Za-z]+)/g, (_match, key: string) => {
    keys.push(key)
    return '([^/]+)'
  })
  return { pattern: new RegExp(`^${source}$`), keys }
}

export class MockApi {
  /** The signed-in user, or `null` for no session (`/me` answers 401). */
  me: MeResponse | null = meFixtures.superAdmin
  /** The accounts that can sign in, by email. Company Admin assignments update them. */
  accounts: Record<string, MeResponse> = Object.fromEntries(
    Object.values(meFixtures).map((account) => [account.user.email, structuredClone(account)]),
  )
  /** The group settings (ORG-01); `/branding` is derived from them. */
  groupSettings: GroupSettings = { ...groupSettingsFixture }
  /** Users of the group (`/group/users`). */
  users: UserRef[] = Object.values(userFixtures)
  /** Group Super Admin assignments (IAM-05). */
  groupAdmins: GroupRoleAssignment[] = [superAdminAssignment(userFixtures.superAdmin, 'ga-1')]
  /** Companies (ORG-02), with their Company Admins by company ID. */
  companies: Company[] = companyFixtures()
  companyAdmins = new Map<string, CompanyAdmin[]>([
    [ids.df18, [companyAdmin(userFixtures.companyAdmin, 'ca-1')]],
  ])
  /** Every request the page sent to the API, in order. */
  readonly requests: { method: string; path: string; search: string; body: unknown }[] = []
  private readonly handlers: RegisteredHandler[] = []

  constructor() {
    this.on('GET', '/api/health', () => ({ json: { status: 'ok' } }))
    this.on('GET', '/api/v1/me', () =>
      this.me ? { json: this.me satisfies MeResponse } : problemResponse(401, 'UNAUTHENTICATED'),
    )
    this.on('POST', '/api/v1/auth/login', ({ body }) => {
      const { email, password } = body as LoginRequest
      const account = this.accounts[email.trim().toLowerCase()]
      if (!account || password !== MOCK_PASSWORD) return problemResponse(401, 'INVALID_CREDENTIALS')
      this.me = account
      return { json: { user: account.user } satisfies LoginResponse }
    })
    this.on('POST', '/api/v1/auth/logout', () => {
      if (!this.me) return problemResponse(401, 'UNAUTHENTICATED')
      this.me = null
      return { status: 204 }
    })
    this.on('GET', '/api/v1/branding', () => ({
      json: {
        groupName: this.groupSettings.name,
        logoUrl: this.groupSettings.logoUrl,
        defaultLocale: this.groupSettings.defaultLocale,
      } satisfies Branding,
    }))
    this.on('GET', '/api/v1/group/settings', () =>
      this.requireGroup('org.group_settings.read', () => ({
        json: this.groupSettings satisfies GroupSettings,
      })),
    )
    this.on('PATCH', '/api/v1/group/settings', ({ body }) =>
      this.requireGroup('org.group_settings.update', () => {
        this.groupSettings = {
          ...this.groupSettings,
          ...(body as UpdateGroupSettingsRequest),
          updatedAt: new Date().toISOString(),
          updatedBy: this.me?.user.id ?? null,
        }
        return { json: this.groupSettings satisfies GroupSettings }
      }),
    )
    this.registerGroupAdmins()
    this.registerCompanies()
    this.registerTenant()
  }

  private registerGroupAdmins(): void {
    this.on('GET', '/api/v1/group/role-assignments', () =>
      this.requireGroup('iam.group_role_assignment.manage', () => ({
        json: { data: this.groupAdmins, nextCursor: null } satisfies GroupRoleAssignmentList,
      })),
    )
    this.on('POST', '/api/v1/group/role-assignments', ({ body }) =>
      this.requireGroup('iam.group_role_assignment.manage', () => {
        const { userId } = body as CreateGroupRoleAssignmentRequest
        const user = this.users.find((candidate) => candidate.id === userId)
        if (!user) return problemResponse(422, 'USER_NOT_FOUND')
        if (this.groupAdmins.some((item) => item.user.id === userId)) {
          return problemResponse(409, 'ROLE_ALREADY_ASSIGNED')
        }
        const created = superAdminAssignment(user, `ga-${Date.now()}`)
        this.groupAdmins = [...this.groupAdmins, created]
        return { status: 201, json: created satisfies GroupRoleAssignment }
      }),
    )
    this.on('DELETE', '/api/v1/group/role-assignments/:id', ({ params }) =>
      this.requireGroup('iam.group_role_assignment.manage', () => {
        if (!this.groupAdmins.some((item) => item.id === params.id)) {
          return problemResponse(404, 'NOT_FOUND')
        }
        if (this.groupAdmins.length === 1) return problemResponse(409, 'LAST_SUPER_ADMIN')
        this.groupAdmins = this.groupAdmins.filter((item) => item.id !== params.id)
        return { status: 204 }
      }),
    )
    this.on('GET', '/api/v1/group/users', ({ url }) =>
      this.requireGroup('iam.user.read', () => {
        const query = (url.searchParams.get('query') ?? '').toLowerCase()
        const data = this.users.filter(
          (user) =>
            user.fullName.toLowerCase().includes(query) || user.email.toLowerCase().includes(query),
        )
        return { json: { data, nextCursor: null } satisfies UserList }
      }),
    )
  }

  private registerTenant(): void {
    this.on('GET', '/api/v1/company', ({ request }) => {
      if (!this.me) return problemResponse(401, 'UNAUTHENTICATED')
      const companyId = request.headers()['x-company-id']
      if (!companyId) return problemResponse(403, 'TENANT_REQUIRED')
      const member = this.me.companies.find((company) => company.id === companyId)
      const company = this.companies.find((candidate) => candidate.id === companyId)
      if (!member || !company) return problemResponse(403, 'TENANT_FORBIDDEN')
      return { json: company satisfies Company }
    })
  }

  /** Mirrors a Company Admin assignment into the account's /me, as the API does. */
  private syncCompanyAdmin(userId: string, companyId: string, assigned: boolean): void {
    const account = Object.values(this.accounts).find((candidate) => candidate.user.id === userId)
    const company = this.companies.find((candidate) => candidate.id === companyId)
    if (!account || !company) return
    const existing = account.companies.find((candidate) => candidate.id === companyId)
    if (assigned && !existing) {
      account.companies.push({
        id: company.id,
        code: company.code,
        displayName: company.displayName,
        brandColor: company.brandColor,
        status: company.status,
        roles: ['company_admin'],
        permissions: companyAdminPermissions,
      })
    } else if (!assigned && existing) {
      account.companies = account.companies.filter((candidate) => candidate.id !== companyId)
    }
  }

  private registerCompanies(): void {
    const find = (id: string | undefined) => this.companies.find((company) => company.id === id)
    const fieldProblem = (code: string, path: string): MockResponse => ({
      status: 422,
      json: { ...problem(422, code), errors: [{ path, code, message: code }] },
    })
    this.on('GET', '/api/v1/group/companies', ({ url }) =>
      this.requireGroup('org.company.read', () => {
        const query = (url.searchParams.get('query') ?? '').toLowerCase()
        const status = url.searchParams.get('status')
        const data = this.companies
          .filter(
            (company) =>
              (!query ||
                [company.code, company.displayName, company.legalName].some((value) =>
                  value.toLowerCase().includes(query),
                )) &&
              (!status || company.status === status),
          )
          .map(companySummary)
        return { json: { data, nextCursor: null } satisfies CompanyList }
      }),
    )
    this.on('POST', '/api/v1/group/companies', ({ body }) =>
      this.requireGroup('org.company.create', () => {
        const input = body as CreateCompanyRequest
        if (this.companies.some((company) => company.code === input.code)) {
          return fieldProblem('COMPANY_CODE_TAKEN', 'code')
        }
        const parent = input.parentCompanyId ? find(input.parentCompanyId) : undefined
        const created: Company = {
          ...(companyFixtures()[1] as Company),
          id: `01938000-0000-7000-8000-${String(Date.now()).slice(-12).padStart(12, '0')}`,
          code: input.code,
          legalName: input.legalName,
          displayName: input.displayName,
          parentCompanyId: parent?.id ?? null,
          parent: parent
            ? {
                id: parent.id,
                code: parent.code,
                displayName: parent.displayName,
                status: parent.status,
              }
            : null,
          children: [],
          brandColor: input.brandColor ?? null,
          defaultTimezone: input.defaultTimezone ?? this.groupSettings.defaultTimezone,
          address: input.address ?? null,
          taxId: input.taxId ?? null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }
        this.companies = [...this.companies, created]
        return { status: 201, json: created satisfies Company }
      }),
    )
    this.on('GET', '/api/v1/group/companies/:id', ({ params }) =>
      this.requireGroup('org.company.read', () => {
        const company = find(params.id)
        return company ? { json: company } : problemResponse(404, 'NOT_FOUND')
      }),
    )
    this.on('PATCH', '/api/v1/group/companies/:id', ({ params, body }) =>
      this.requireGroup('org.company.update', () => {
        const company = find(params.id)
        if (!company) return problemResponse(404, 'NOT_FOUND')
        const { code: _code, ...fields } = body as UpdateCompanyRequest
        Object.assign(company, fields, { updatedAt: new Date().toISOString() })
        return { json: company }
      }),
    )
    this.on('POST', '/api/v1/group/companies/:id/archive', ({ params, body }) =>
      this.requireGroup('org.company.archive', () => {
        const company = find(params.id)
        if (!company) return problemResponse(404, 'NOT_FOUND')
        if ((body as ArchiveCompanyRequest).confirmCode !== company.code) {
          return fieldProblem('COMPANY_CONFIRM_CODE_MISMATCH', 'confirmCode')
        }
        Object.assign(company, { status: 'archived', archivedAt: new Date().toISOString() })
        return { json: company }
      }),
    )
    this.on('POST', '/api/v1/group/companies/:id/unarchive', ({ params }) =>
      this.requireGroup('org.company.archive', () => {
        const company = find(params.id)
        if (!company) return problemResponse(404, 'NOT_FOUND')
        Object.assign(company, { status: 'active', archivedAt: null, archivedBy: null })
        return { json: company }
      }),
    )
    this.on('GET', '/api/v1/group/companies/:id/admins', ({ params }) =>
      this.requireGroup('iam.role_assignment.manage', () => ({
        json: {
          data: this.companyAdmins.get(params.id ?? '') ?? [],
          nextCursor: null,
        } satisfies CompanyAdminList,
      })),
    )
    this.on('POST', '/api/v1/group/companies/:id/admins', ({ params, body }) =>
      this.requireGroup('iam.role_assignment.manage', () => {
        const user = this.users.find(
          (candidate) => candidate.id === (body as AssignCompanyAdminRequest).userId,
        )
        if (!user) return fieldProblem('USER_NOT_FOUND', 'userId')
        const list = this.companyAdmins.get(params.id ?? '') ?? []
        if (list.some((admin) => admin.user.id === user.id)) {
          return problemResponse(409, 'ROLE_ALREADY_ASSIGNED')
        }
        const created = companyAdmin(user, `ca-${Date.now()}`)
        this.companyAdmins.set(params.id ?? '', [...list, created])
        this.syncCompanyAdmin(user.id, params.id ?? '', true)
        return { status: 201, json: created satisfies CompanyAdmin }
      }),
    )
    this.on('DELETE', '/api/v1/group/companies/:id/admins/:userId', ({ params }) =>
      this.requireGroup('iam.role_assignment.manage', () => {
        const list = this.companyAdmins.get(params.id ?? '') ?? []
        if (!list.some((admin) => admin.user.id === params.userId)) {
          return problemResponse(404, 'NOT_FOUND')
        }
        this.companyAdmins.set(
          params.id ?? '',
          list.filter((admin) => admin.user.id !== params.userId),
        )
        this.syncCompanyAdmin(params.userId ?? '', params.id ?? '', false)
        return { status: 204 }
      }),
    )
  }

  /** Answers like the API's guards: 401 without a session, 403 without the group permission. */
  requireGroup(permission: string, respond: () => MockResponse): MockResponse {
    if (!this.me) return problemResponse(401, 'UNAUTHENTICATED')
    if (!(this.me.groupPermissions as string[]).includes(permission)) {
      return problemResponse(403, 'FORBIDDEN')
    }
    return respond()
  }

  signOut(): void {
    this.me = null
  }

  /** Adds or overrides an endpoint. `path` may contain `:params`, for example `/companies/:id`. */
  on(method: string, path: string, handler: MockHandler): void {
    this.handlers.unshift({ method, ...compile(path), handler })
  }

  /** Requests sent to `method path` (exact path, any query string). */
  requestsTo(method: string, path: string) {
    return this.requests.filter((entry) => entry.method === method && entry.path === path)
  }

  async install(context: BrowserContext): Promise<void> {
    await context.route(
      (url) => url.pathname === '/api' || url.pathname.startsWith('/api/'),
      (route, request) => this.dispatch(route, request),
    )
  }

  private async dispatch(route: Route, request: Request): Promise<void> {
    const url = new URL(request.url())
    const method = request.method()
    let body: unknown
    try {
      body = request.postDataJSON()
    } catch {
      body = request.postData()
    }
    this.requests.push({ method, path: url.pathname, search: url.search, body })

    let response: MockResponse = problemResponse(404, 'NOT_FOUND')
    for (const entry of this.handlers) {
      if (entry.method !== method) continue
      const match = entry.pattern.exec(url.pathname)
      if (!match) continue
      const params = Object.fromEntries(
        entry.keys.map((key, index) => [key, decodeURIComponent(match[index + 1] ?? '')]),
      )
      response = await entry.handler({ request, url, params, body })
      break
    }

    const status = response.status ?? 200
    const isProblem = status >= 400
    await route.fulfill({
      status,
      headers: {
        ...(response.json !== undefined && {
          'Content-Type': isProblem ? 'application/problem+json' : 'application/json',
        }),
        ...response.headers,
      },
      body: response.json === undefined ? '' : JSON.stringify(response.json),
    })
  }
}
