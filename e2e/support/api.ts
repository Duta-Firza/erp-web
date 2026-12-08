import type {
  ApprovalFlow,
  ArchiveCompanyRequest,
  AssignCompanyAdminRequest,
  AttendanceDayLeave,
  AttendanceEvent,
  AttendancePolicy,
  AuditLogEntry,
  AuditLogList,
  Branding,
  ClientConfig,
  Company,
  CompanyAdmin,
  CompanyAdminList,
  CompanyList,
  CompanyMemberRoles,
  CompanyRoleAssignment,
  CompanyRoleAssignmentList,
  CompanySettings,
  CreateAttendanceEventRequest,
  CreateCompanyRequest,
  CreateCompanyRoleAssignmentRequest,
  CreateFeedbackRequest,
  CreateGroupRoleAssignmentRequest,
  Department,
  Employee,
  FeedbackDetail,
  GroupRoleAssignment,
  GroupRoleAssignmentList,
  GroupSettings,
  GroupUser,
  Invitation,
  JobLevel,
  LeaveBalance,
  LeaveBalanceImport,
  LeaveRequestDetail,
  LoginRequest,
  LoginResponse,
  MeResponse,
  MySession,
  PermissionCode,
  Position,
  RecomputeAttendanceDaysRequest,
  SubmitAttendanceCorrection,
  SubmitLeaveRequest,
  SystemStatus,
  UpdateCompanyRequest,
  UpdateCompanySettingsRequest,
  UpdateGroupSettingsRequest,
  UserList,
  UserSession,
  WorkLocation,
} from '../../src/api/generated/model'
import {
  auditFixtures,
  companyAdmin,
  companyAdminPermissions,
  companyFixtures,
  companySummary,
  employeePermissions,
  groupSettingsFixture,
  hrAdminPermissions,
  ids,
  meFixtures,
  problem,
  superAdminAssignment,
  userFixtures,
} from '../../src/test/fixtures'
import { dewiLeaveApproval } from '../../src/test/fixtures/approvals'
import type { DayCorrections } from '../../src/test/fixtures/attendance-days'
import { departmentFixtures } from '../../src/test/fixtures/departments'
import { andiAccount, dewiAccount, employeeFixtures } from '../../src/test/fixtures/employees'
import { feedbackFixtures } from '../../src/test/fixtures/feedback'
import type { CalendarLeave } from '../../src/test/fixtures/leave-mine'
import { jobLevelFixtures, positionFixtures } from '../../src/test/fixtures/positions'
import { employeeScheduleFixtures, scheduleFixtures } from '../../src/test/fixtures/schedules'
import { systemStatusFixture } from '../../src/test/fixtures/system-status'
import { workLocationFixtures } from '../../src/test/fixtures/work-locations'
import { type MockEmail, registerAccount } from './mock-account'
import { type MockApproval, registerApprovals } from './mock-approvals'
import { registerAttendancePolicy } from './mock-attendance'
import { type ClockRequest, registerClock } from './mock-clock'
import { type MockCorrection, registerCorrections } from './mock-corrections'
import { registerDays } from './mock-days'
import { registerDepartments } from './mock-departments'
import { registerDirectory } from './mock-directory'
import { registerEmployees } from './mock-employees'
import { registerFeedback } from './mock-feedback'
import { type MockFile, type MockUpload, registerFiles, registerStorage } from './mock-files'
import { defaultHolidays, registerHolidays } from './mock-holidays'
import { type MockImport, registerImports } from './mock-imports'
import { type ActivationToken, registerInvitations } from './mock-invitations'
import { type MockLeaveState, registerLeave } from './mock-leave'
import { type MockLeaveAdjustment, registerLeaveAdmin } from './mock-leave-admin'
import {
  dewiApprovedLeave,
  type MockLeaveRequest,
  registerLeaveRequests,
} from './mock-leave-requests'
import {
  type MockMfaLogin,
  type MockMyMfa,
  mfaSetupGuard,
  registerMfaLogin,
  registerMfaSettings,
  startMfaChallenge,
} from './mock-mfa'
import { registerMyLeave } from './mock-my-leave'
import { type MockNotificationState, registerNotifications } from './mock-notifications'
import { registerPositions } from './mock-positions'
import { registerReports } from './mock-reports'
import { registerSchedules } from './mock-schedules'
import { defaultSessions, registerSessions } from './mock-sessions'
import { registerTeam } from './mock-team'
import { fieldProblem, registerWorkLocations } from './mock-work-locations'

/*
 * A mock of the erp-api for Playwright. CI runs the e2e suite without a real API, so every
 * `/api/...` request of the page is answered here, with bodies typed by the generated client.
 * Tests change the state (`api.me`, `api.signOut()`) or add handlers (`api.on(...)`); a handler
 * added later wins over an earlier one for the same route. Unknown endpoints answer 404.
 */

/**
 * The parts of Playwright's `BrowserContext`, `Route` and `Request` the mock uses. Playwright's own
 * objects satisfy them, and the Lighthouse mock server (e2e/lighthouse/mock-server.ts) implements
 * them over plain HTTP, so the same handlers answer both.
 */
export interface MockRouteRequest {
  url(): string
  method(): string
  headers(): Record<string, string>
  postData(): string | null
  postDataJSON(): unknown
  postDataBuffer(): Buffer | null
}

export interface MockRoute {
  fulfill(response: {
    status?: number
    headers?: Record<string, string>
    contentType?: string
    body?: string | Buffer
  }): Promise<void>
}

export interface MockContext {
  route(
    url: RegExp | ((url: URL) => boolean),
    handler: (route: MockRoute, request: MockRouteRequest) => Promise<void>,
  ): Promise<unknown>
}

export interface MockResponse {
  status?: number
  json?: unknown
  /** A raw body (a file download), instead of `json`. */
  body?: Buffer
  headers?: Record<string, string>
}

export interface MockRequest {
  request: MockRouteRequest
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

/** A 1 × 1 light grey PNG, served for every map tile. */
const TILE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGP4DwABAQEAG5ox3gAAAABJRU5ErkJggg==',
  'base64',
)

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
    [...Object.values(meFixtures), dewiAccount, andiAccount].map((account) => [
      account.user.email,
      structuredClone(account),
    ]),
  )
  /** The group settings (ORG-01); `/branding` is derived from them. */
  groupSettings: GroupSettings = { ...groupSettingsFixture }
  /** Users of the group (`/group/users`). */
  users: GroupUser[] = Object.values(userFixtures)
  /** Group Super Admin assignments (IAM-05). */
  groupAdmins: GroupRoleAssignment[] = [superAdminAssignment(userFixtures.superAdmin, 'ga-1')]
  /** Companies (ORG-02), with their Company Admins by company ID. */
  companies: Company[] = companyFixtures()
  companyAdmins = new Map<string, CompanyAdmin[]>([
    [ids.df18, [companyAdmin(userFixtures.companyAdmin, 'ca-1')]],
  ])
  /** Audit entries (PLT-01), newest first. Company updates add one, as the API does. */
  auditEntries: AuditLogEntry[] = auditFixtures()
  /** Company role assignments (IAM-05) by company ID: the tenant view of the roles. */
  companyRoles = new Map<string, CompanyMemberRoles[]>([
    [
      ids.df18,
      [
        {
          user: userFixtures.companyAdmin,
          roles: [{ id: 'ra-1', roleCode: 'company_admin', createdAt: '2026-12-01T03:00:00Z' }],
        },
        {
          user: userFixtures.member,
          roles: [{ id: 'ra-2', roleCode: 'hr_admin', createdAt: '2026-12-01T04:00:00Z' }],
        },
      ],
    ],
    [
      ids.df,
      [
        {
          user: userFixtures.companyAdmin,
          roles: [{ id: 'ra-3', roleCode: 'hr_admin', createdAt: '2026-12-01T03:00:00Z' }],
        },
      ],
    ],
  ])
  /** Company settings (ORG-07) by company ID, without the timezone (it lives on the company). */
  companySettings = new Map<string, Omit<CompanySettings, 'timezone'>>()
  /** Whether reverse geocoding (ATT-05) answers; false sends 503 GEOCODING_UNAVAILABLE. */
  geocodingAvailable = true
  /** Work locations (ORG-04) by company ID. */
  workLocations: Map<string, WorkLocation[]> = workLocationFixtures()
  /** Departments (ORG-05) by company ID. */
  departments: Map<string, Department[]> = departmentFixtures()
  /** Job levels and positions (ORG-06) by company ID. */
  jobLevels: Map<string, JobLevel[]> = jobLevelFixtures()
  positions: Map<string, Position[]> = positionFixtures()
  /** Employees (PPL-01) by company ID. */
  employees: Map<string, Employee[]> = employeeFixtures()
  /**
   * Extra active employees per company and placement (`<companyId>:<id>`), added to the ones in
   * `employees` for the in-use checks of departments, positions and job levels.
   */
  activeEmployeeCounts = new Map<string, number>()
  /** Passwords changed in this test, by email; every other account accepts MOCK_PASSWORD. */
  passwords: Record<string, string> = {}
  /** Password reset tokens (IAM-02) and the email they belong to. */
  resetTokens = new Map<string, string>()
  /** Invitations (IAM-03) by company ID, newest first. */
  invitations = new Map<string, Invitation[]>()
  /** Activation links (IAM-03) that still work. */
  activationTokens = new Map<string, ActivationToken>()
  /** Upload intents (PLT-02) by upload ID, and what storage received for them. */
  uploads = new Map<string, MockUpload>()
  /** Completed files (PLT-02) by file ID. */
  files = new Map<string, MockFile>()
  /** Requests the page sent to the mocked storage (PLT-02). */
  readonly storageRequests: { method: string; url: string }[] = []
  /** Makes the mocked storage answer 503 to everything. */
  storageDown = false
  /** Holds each upload to storage this long, so the progress bar can be seen. */
  storageDelayMs = 0
  /** The signed-in user's sessions (IAM-04), the current one first. */
  mySessions: MySession[] = defaultSessions()
  /** Other users' active sessions (IAM-04), by user ID. */
  userSessions = new Map<string, UserSession[]>()
  /** Employee imports (PPL-04) by ID, and the text of their files. */
  imports = new Map<string, MockImport>()
  importFiles = new Map<string, string>()
  /** Polls a running import answers "still running" before it moves on (0: at once). */
  importPolls = 1
  /** Holidays (ATT-01): the group calendar, company holidays and exclusions by company ID. */
  holidays = defaultHolidays()
  /** Work schedules (ATT-02) and assignments by company ID. */
  schedules = scheduleFixtures()
  employeeSchedules = employeeScheduleFixtures()
  /** Saved attendance policies (ATT-03) by company ID; others get the defaults. */
  attendancePolicies = new Map<string, AttendancePolicy>()
  /** Employees who accepted the location consent (ATT-04), by employee ID. */
  attendanceConsents = new Set<string>()
  /** Stored clock events (ATT-04), oldest first, with the key and body they came with. */
  clockEvents: {
    employeeId: string
    key: string
    body: CreateAttendanceEventRequest
    kind: 'in' | 'out'
    event: AttendanceEvent
  }[] = []
  /** Incomplete days (ATT-11) the Today card reports for every employee, `YYYY-MM-DD`. */
  incompleteDays: string[] = []
  /** Clock-outs HR recorded (ATT-11), by `<employeeId>:<date>`. */
  hrClockOuts = new Map<string, AttendanceEvent>()
  /** Approved leave days (ATT-13) attendance shows, by `<employeeId>:<date>`. */
  attendanceLeave = new Map<string, AttendanceDayLeave>()
  /** Attendance corrections (ATT-12) of every company, oldest first. */
  corrections: MockCorrection[] = []
  /** The latest correction of each day, as the day mocks apply it (set by the corrections mock). */
  correctionDays: () => DayCorrections = () => new Map()
  /** Seeds a correction as if the employee sent it (set by the corrections mock). */
  seedCorrection: (
    companyId: string,
    employee: Employee,
    userId: string,
    body: SubmitAttendanceCorrection,
    id?: string,
  ) => MockCorrection = () => {
    throw new Error('The corrections mock is not registered')
  }
  /** Whether report exports (ATT-10) answer 422 EXPORT_TOO_LARGE. */
  exportTooLarge = false
  /** Every clock event request the page sent, with its Idempotency-Key. */
  readonly clockRequests: ClockRequest[] = []
  /** Recompute requests (ATT-07) the page sent, in order. */
  readonly recomputes: RecomputeAttendanceDaysRequest[] = []
  /** Answers clock events instead of the mock, for example with CLOCK_IN_TOO_EARLY. */
  clockResponder: ((body: CreateAttendanceEventRequest) => MockResponse | undefined) | undefined
  /** Approval flows (APR-01) by company ID; unset companies get the fixtures. */
  approvalFlows = new Map<string, ApprovalFlow[]>()
  /** Approval instances (APR-01, APR-02) of every company. */
  approvals: MockApproval[] = [{ companyId: ids.df, detail: dewiLeaveApproval() }]
  /** Who the next step of an approved instance goes to (APR-01). */
  nextApprovers: { userId: string; fullName: string }[] = [
    { userId: ids.companyAdmin, fullName: 'Siti Rahma' },
  ]
  /** Answers a decision instead of the mock, for example with a module's refusal. */
  approvalResponder:
    | ((approval: MockApproval, outcome: 'approve' | 'reject') => MockResponse | undefined)
    | undefined
  /** Leave types, policies and settings (LEV-01, LEV-02) by company ID. */
  leave = new Map<string, MockLeaveState>()
  /** Leave requests (LEV-04, LEV-05) of every company: Dewi has an approved leave in DF. */
  leaveRequests: MockLeaveRequest[] = [
    { companyId: ids.df, userId: dewiAccount.user.id, detail: dewiApprovedLeave() },
  ]
  /** Balance adjustments HR made (LEV-08), oldest first. */
  leaveAdjustments: MockLeaveAdjustment[] = []
  /** The opening-balance import in progress (LEV-08). */
  leaveBalanceImport: LeaveBalanceImport | undefined
  /** A leave request as its detail shows it to the signed-in user (set by the leave mock). */
  leaveRequestView: (leave: MockLeaveRequest) => LeaveRequestDetail = (leave) => leave.detail
  /** Leave balances (LEV-06) by employee ID; others get Dewi's annual leave. */
  myLeaveBalances = new Map<string, LeaveBalance[]>()
  /** Extra leave days the team calendar (LEV-07) lists, besides the leave requests. */
  calendarLeaves: CalendarLeave[] = []
  /** Answers a leave submission instead of the mock, for example with LEAVE_OVERLAP. */
  leaveSubmitResponder: ((body: SubmitLeaveRequest) => MockResponse | undefined) | undefined
  /** Notifications, settings and push devices (PLT-04) by user ID. */
  notificationStates = new Map<string, MockNotificationState>()
  /** Whether the server has VAPID keys (PLT-04): false answers `enabled: false`. */
  pushEnabled = true
  /** Accounts (by email) that sign in with a second factor in this test (OPS-05). */
  mfaLogins = new Map<string, MockMfaLogin>()
  /** The sign-in waiting for its second factor (the `erp_mfa` cookie). */
  mfaChallenge: { email: string; attempts: number } | null = null
  /** The second factor is locked (`429 TOO_MANY_ATTEMPTS`). */
  mfaLocked = false
  /** Each user's own 2FA once a spec reads or changes it, by user ID (OPS-05). */
  myMfa = new Map<string, MockMyMfa>()
  /** The session signed in more than 10 minutes ago: 2FA changes need the password. */
  mfaReauthRequired = false
  /** How many 2FA setups were started (each makes a new secret). */
  mfaSetupStarts = 0
  /** 2FA resets by a Group Super Admin, oldest first. */
  readonly mfaResets: { userId: string; reason: string }[] = []
  /** Emails the API "sent" (PLT-03), oldest first. */
  outbox: MockEmail[] = []
  /** The browser's error tracking config (OPS-04): no DSN, so no Sentry code loads. */
  clientConfig: ClientConfig = { environment: 'test', sentry: null }
  /** Feedback (OPS-06), newest first, the bodies "Kirim masukan" sent, and the rate limit. */
  feedback: FeedbackDetail[] = feedbackFixtures()
  readonly feedbackRequests: CreateFeedbackRequest[] = []
  feedbackRateLimited = false
  /** "Status sistem" (OPS-04). */
  systemStatus: SystemStatus = systemStatusFixture('ok')
  /** Every request the page sent to the API, in order. */
  readonly requests: { method: string; path: string; search: string; body: unknown }[] = []
  private readonly handlers: RegisteredHandler[] = []

  constructor() {
    // Rina holds HR Admin in DF18 in the role store above: her /me says so too.
    const rina = this.accounts[userFixtures.member.email]
    const rinaDf18 = rina?.companies.find((company) => company.id === ids.df18)
    if (rina && rinaDf18) {
      // She also works there: the implicit employee role stays.
      rinaDf18.roles = ['hr_admin', 'employee']
      rinaDf18.permissions = [...new Set([...hrAdminPermissions, ...employeePermissions])]
      rinaDf18.canApprove = true
      // HR Admin requires 2FA (OPS-05); like every default persona, her session passed it.
      rina.mfa = { enabled: true, required: true, setupRequired: false }
    }
    this.on('GET', '/api/health', () => ({ json: { status: 'ok' } }))
    this.on('GET', '/api/v1/client-config', () => ({
      json: this.clientConfig satisfies ClientConfig,
    }))
    this.on('GET', '/api/v1/group/system-status', () =>
      this.requireGroup('platform.system_status.read', () => ({
        json: this.systemStatus satisfies SystemStatus,
      })),
    )
    this.on('GET', '/api/v1/me', () =>
      this.me ? { json: this.me satisfies MeResponse } : problemResponse(401, 'UNAUTHENTICATED'),
    )
    this.on('POST', '/api/v1/auth/login', ({ body }) => {
      const { email, password } = body as LoginRequest
      const key = email.trim().toLowerCase()
      const account = this.accounts[key]
      if (!account || password !== (this.passwords[key] ?? MOCK_PASSWORD)) {
        return problemResponse(401, 'INVALID_CREDENTIALS')
      }
      // IAM-04: a disabled account cannot sign in.
      if (this.users.some((user) => user.email === key && user.status === 'disabled')) {
        return problemResponse(403, 'ACCOUNT_DISABLED')
      }
      // OPS-05: with 2FA, a challenge instead of a session.
      const challenge = startMfaChallenge(this, key)
      if (challenge) return challenge
      this.me = account
      return { json: { status: 'signed_in', user: account.user } satisfies LoginResponse }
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
        const input = body as UpdateGroupSettingsRequest
        const logo = this.resolveLogo(input.logoFileId, 'group_logo')
        if (logo === 'missing') return fieldProblem('FILE_NOT_FOUND', 'logoFileId')
        this.groupSettings = {
          ...this.groupSettings,
          ...input,
          ...logo,
          updatedAt: new Date().toISOString(),
          updatedBy: this.me?.user.id ?? null,
        }
        return { json: this.groupSettings satisfies GroupSettings }
      }),
    )
    this.registerGroupAdmins()
    this.registerCompanies()
    this.registerTenant()
    this.registerCompanySettings()
    this.registerCompanyRoles()
    this.registerAudit()
    registerWorkLocations(this)
    registerDepartments(this)
    registerPositions(this)
    registerEmployees(this)
    registerAccount(this)
    registerInvitations(this)
    registerFiles(this)
    registerSessions(this)
    registerDirectory(this)
    registerImports(this)
    registerHolidays(this)
    registerSchedules(this)
    registerAttendancePolicy(this)
    registerClock(this)
    registerDays(this)
    registerTeam(this)
    registerReports(this)
    registerNotifications(this)
    registerApprovals(this)
    registerLeave(this)
    registerLeaveRequests(this)
    registerCorrections(this)
    registerMyLeave(this)
    registerLeaveAdmin(this)
    registerFeedback(this)
    registerMfaLogin(this)
    registerMfaSettings(this)
  }

  /**
   * The logo fields for a `logoFileId` in a PATCH: unchanged (`{}`), removed, a completed upload of
   * the right purpose, or `'missing'` (FILE_NOT_FOUND).
   */
  resolveLogo(
    fileId: string | null | undefined,
    purpose: 'group_logo' | 'company_logo',
  ): { logoFileId?: string | null; logoUrl?: string | null } | 'missing' {
    if (fileId === undefined) return {}
    if (fileId === null) return { logoFileId: null, logoUrl: null }
    const file = this.files.get(fileId)
    if (!file || file.purpose !== purpose) return 'missing'
    return { logoFileId: fileId, logoUrl: file.url }
  }

  /** How many active employees a department, position or job level has (in-use checks). */
  activeEmployeesIn(
    companyId: string,
    placement: { departmentId?: string; positionId?: string; jobLevelId?: string },
  ): number {
    const id = placement.departmentId ?? placement.positionId ?? placement.jobLevelId ?? ''
    const levelPositions = new Set(
      (this.positions.get(companyId) ?? [])
        .filter((position) => position.jobLevelId === placement.jobLevelId)
        .map((position) => position.id),
    )
    const holding = (this.employees.get(companyId) ?? []).filter(
      (employee) =>
        employee.status === 'active' &&
        (placement.departmentId
          ? employee.departmentId === placement.departmentId
          : employee.positions.some(
              (held) =>
                held.active &&
                (placement.positionId
                  ? held.positionId === placement.positionId
                  : levelPositions.has(held.positionId)),
            )),
    ).length
    return holding + (this.activeEmployeeCounts.get(`${companyId}:${id}`) ?? 0)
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

  private registerCompanySettings(): void {
    const settingsOf = (companyId: string): CompanySettings => {
      const company = this.companies.find((candidate) => candidate.id === companyId)
      const stored = this.companySettings.get(companyId) ?? {
        workWeek: [1, 2, 3, 4, 5],
        defaultLocale: this.groupSettings.defaultLocale,
      }
      return { ...stored, timezone: company?.defaultTimezone ?? 'Asia/Jakarta' }
    }
    this.on('GET', '/api/v1/company-settings', (request) =>
      this.requireTenant(request, 'org.company_settings.read', (companyId) => ({
        json: settingsOf(companyId) satisfies CompanySettings,
      })),
    )
    this.on('PATCH', '/api/v1/company-settings', (request) =>
      this.requireTenant(request, 'org.company_settings.update', (companyId) => {
        const { timezone, ...changes } = request.body as UpdateCompanySettingsRequest
        if (changes.workWeek?.length === 0) {
          return {
            status: 422,
            json: {
              ...problem(422, 'WORK_WEEK_EMPTY'),
              errors: [{ path: 'workWeek', code: 'WORK_WEEK_EMPTY', message: 'WORK_WEEK_EMPTY' }],
            },
          }
        }
        const { timezone: _timezone, ...current } = settingsOf(companyId)
        this.companySettings.set(companyId, { ...current, ...changes })
        const company = this.companies.find((candidate) => candidate.id === companyId)
        if (company && timezone) company.defaultTimezone = timezone
        return { json: settingsOf(companyId) satisfies CompanySettings }
      }),
    )
  }

  private registerCompanyRoles(): void {
    const permissionsOf = (roles: string[]): PermissionCode[] => [
      ...new Set([
        ...(roles.includes('company_admin') ? companyAdminPermissions : []),
        ...(roles.includes('hr_admin') ? hrAdminPermissions : []),
      ]),
    ]
    const syncAccount = (userId: string, companyId: string) => {
      const account = Object.values(this.accounts).find((candidate) => candidate.user.id === userId)
      const entry = account?.companies.find((company) => company.id === companyId)
      const held = (this.companyRoles.get(companyId) ?? [])
        .find((member) => member.user.id === userId)
        ?.roles.map((role) => role.roleCode)
      if (entry && held) {
        // The implicit employee role (an active employment) is not a role assignment: it stays.
        const employed = entry.roles.includes('employee')
        entry.roles = employed ? [...held, 'employee'] : held
        entry.permissions = [
          ...new Set([...permissionsOf(held), ...(employed ? employeePermissions : [])]),
        ]
        entry.canApprove = entry.permissions.includes('approvals.request.read')
      }
    }
    const tenant = this.requireTenant.bind(this)
    this.on('GET', '/api/v1/role-assignments', (request) =>
      tenant(request, 'iam.role_assignment.read', (companyId) => {
        const role = request.url.searchParams.get('roleCode')
        const data = (this.companyRoles.get(companyId) ?? []).filter(
          (member) => !role || member.roles.some((held) => held.roleCode === role),
        )
        return { json: { data, nextCursor: null } satisfies CompanyRoleAssignmentList }
      }),
    )
    this.on('POST', '/api/v1/role-assignments', (request) =>
      tenant(request, 'iam.role_assignment.manage', (companyId) => {
        const { userId, roleCode } = request.body as CreateCompanyRoleAssignmentRequest
        const member = (this.companyRoles.get(companyId) ?? []).find(
          (candidate) => candidate.user.id === userId,
        )
        if (!member) {
          return {
            status: 422,
            json: {
              ...problem(422, 'USER_NOT_MEMBER'),
              errors: [{ path: 'userId', code: 'USER_NOT_MEMBER', message: 'USER_NOT_MEMBER' }],
            },
          }
        }
        if (member.roles.some((held) => held.roleCode === roleCode)) {
          return problemResponse(409, 'ROLE_ALREADY_ASSIGNED')
        }
        const held = { id: `ra-${Date.now()}`, roleCode, createdAt: new Date().toISOString() }
        member.roles.push(held)
        syncAccount(userId, companyId)
        return {
          status: 201,
          json: {
            ...held,
            user: member.user,
            createdBy: this.me?.user.id ?? null,
          } satisfies CompanyRoleAssignment,
        }
      }),
    )
    this.on('DELETE', '/api/v1/role-assignments/:id', (request) =>
      tenant(request, 'iam.role_assignment.manage', (companyId) => {
        const members = this.companyRoles.get(companyId) ?? []
        const member = members.find((candidate) =>
          candidate.roles.some((held) => held.id === request.params.id),
        )
        const role = member?.roles.find((held) => held.id === request.params.id)
        if (!member || !role) return problemResponse(404, 'NOT_FOUND')
        const admins = members.filter((candidate) =>
          candidate.roles.some((held) => held.roleCode === 'company_admin'),
        )
        if (
          role.roleCode === 'company_admin' &&
          admins.length === 1 &&
          !this.me?.groupRoles.includes('group_super_admin')
        ) {
          return problemResponse(409, 'LAST_COMPANY_ADMIN')
        }
        member.roles = member.roles.filter((held) => held.id !== role.id)
        syncAccount(member.user.id, companyId)
        return { status: 204 }
      }),
    )
  }

  private recordAudit(input: {
    company: Company | null
    entityType: string
    entityId: string
    action: string
    changes: Record<string, unknown>
  }): void {
    const actor = this.me
      ? { id: this.me.user.id, fullName: this.me.user.fullName, email: this.me.user.email }
      : null
    this.auditEntries = [
      {
        id: `01938000-0000-7000-8000-${String(Date.now()).slice(-12).padStart(12, '0')}`,
        occurredAt: new Date().toISOString(),
        actorType: 'user',
        actor,
        company: input.company
          ? {
              id: input.company.id,
              code: input.company.code,
              displayName: input.company.displayName,
              status: input.company.status,
            }
          : null,
        entityType: input.entityType,
        entityId: input.entityId,
        action: input.action,
        changes: input.changes,
        metadata: null,
        requestId: 'e2e-request',
        ip: '127.0.0.1',
        userAgent: 'Playwright',
      },
      ...this.auditEntries,
    ]
  }

  private registerAudit(): void {
    const filter = (url: URL, entries: AuditLogEntry[]) => {
      const get = (name: string) => url.searchParams.get(name)
      return entries.filter(
        (entry) =>
          (!get('entityType') || entry.entityType === get('entityType')) &&
          (!get('action') || entry.action === get('action')) &&
          (!get('actorUserId') || entry.actor?.id === get('actorUserId')) &&
          (!get('companyId') ||
            (get('companyId') === 'none'
              ? entry.company === null
              : entry.company?.id === get('companyId'))),
      )
    }
    this.on('GET', '/api/v1/audit-logs', (request) => {
      if (!this.me) return problemResponse(401, 'UNAUTHENTICATED')
      const companyId = request.request.headers()['x-company-id']
      const company = this.me.companies.find((candidate) => candidate.id === companyId)
      if (!company) return problemResponse(403, companyId ? 'TENANT_FORBIDDEN' : 'TENANT_REQUIRED')
      if (!company.permissions.includes('platform.audit_log.read')) {
        return problemResponse(403, 'FORBIDDEN')
      }
      const data = filter(
        request.url,
        this.auditEntries.filter((entry) => entry.company?.id === companyId),
      )
      return { json: { data, nextCursor: null } satisfies AuditLogList }
    })
    this.on('GET', '/api/v1/audit-logs/:id', ({ params }) => {
      const entry = this.auditEntries.find((candidate) => candidate.id === params.id)
      return entry ? { json: entry } : problemResponse(404, 'NOT_FOUND')
    })
    this.on('GET', '/api/v1/group/audit-logs', ({ url }) =>
      this.requireGroup('platform.audit_log.read', () => ({
        json: { data: filter(url, this.auditEntries), nextCursor: null } satisfies AuditLogList,
      })),
    )
    this.on('GET', '/api/v1/group/audit-logs/:id', ({ params }) =>
      this.requireGroup('platform.audit_log.read', () => {
        const entry = this.auditEntries.find((candidate) => candidate.id === params.id)
        return entry ? { json: entry } : problemResponse(404, 'NOT_FOUND')
      }),
    )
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
        logoUrl: company.logoUrl,
        status: company.status,
        roles: ['company_admin'],
        permissions: companyAdminPermissions,
        canApprove: true,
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
        const logo = this.resolveLogo(fields.logoFileId, 'company_logo')
        if (logo === 'missing') return fieldProblem('FILE_NOT_FOUND', 'logoFileId')
        const changes = Object.fromEntries(
          Object.entries(fields)
            .filter(([key, value]) => company[key as keyof Company] !== value)
            .map(([key, value]) => [key, { from: company[key as keyof Company], to: value }]),
        )
        Object.assign(company, fields, logo, { updatedAt: new Date().toISOString() })
        // /me carries the company logo for the switcher.
        for (const account of Object.values(this.accounts)) {
          const membership = account.companies.find((candidate) => candidate.id === company.id)
          if (membership) membership.logoUrl = company.logoUrl
        }
        // A copy: `me` may be a shared fixture.
        if (this.me) {
          this.me = {
            ...this.me,
            companies: this.me.companies.map((candidate) =>
              candidate.id === company.id ? { ...candidate, logoUrl: company.logoUrl } : candidate,
            ),
          }
        }
        this.recordAudit({
          company,
          entityType: 'company',
          entityId: company.id,
          action: 'update',
          changes,
        })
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

  /**
   * Answers like the API's tenant guard: 401 without a session, 403 without `X-Company-Id`, for a
   * company the user cannot open, or without the permission there.
   */
  requireTenant(
    request: MockRequest,
    permission: PermissionCode,
    respond: (companyId: string) => MockResponse | Promise<MockResponse>,
  ): MockResponse | Promise<MockResponse> {
    if (!this.me) return problemResponse(401, 'UNAUTHENTICATED')
    const companyId = request.request.headers()['x-company-id']
    if (!companyId) return problemResponse(403, 'TENANT_REQUIRED')
    const company = this.me.companies.find((candidate) => candidate.id === companyId)
    if (!company) return problemResponse(403, 'TENANT_FORBIDDEN')
    if (!company.permissions.includes(permission)) return problemResponse(403, 'FORBIDDEN')
    return respond(companyId)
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

  async install(context: MockContext): Promise<void> {
    // Map tiles never leave the test machine: a plain tile stands in for OpenStreetMap.
    await context.route(/^https:\/\/tile\.openstreetmap\.org\//, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'image/png',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: TILE_PNG,
      }),
    )
    // Object storage (PLT-02): presigned uploads and downloads go to another origin.
    await registerStorage(this, context)
    await context.route(
      (url) => url.pathname === '/api' || url.pathname.startsWith('/api/'),
      (route, request) => this.dispatch(route, request),
    )
  }

  private async dispatch(route: MockRoute, request: MockRouteRequest): Promise<void> {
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
    // OPS-05: a session that must set up 2FA reaches only the setup allowlist.
    const restricted = mfaSetupGuard(this, method, url.pathname)
    for (const entry of restricted ? [] : this.handlers) {
      if (entry.method !== method) continue
      const match = entry.pattern.exec(url.pathname)
      if (!match) continue
      const params = Object.fromEntries(
        entry.keys.map((key, index) => [key, decodeURIComponent(match[index + 1] ?? '')]),
      )
      response = await entry.handler({ request, url, params, body })
      break
    }
    if (restricted) response = restricted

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
      body: response.body ?? (response.json === undefined ? '' : JSON.stringify(response.json)),
    })
  }
}
