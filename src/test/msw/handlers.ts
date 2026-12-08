import { type AnyHandler, HttpResponse, http } from 'msw'
import type {
  ApprovalRequestTypeList,
  ApprovalsSummary,
  Branding,
  Company,
  GroupRoleAssignmentList,
  GroupSettings,
  HealthResponse,
  LoginResponse,
  MeResponse,
  MyApprovalsSummary,
  NotificationUnreadCount,
  TeamList,
  UserList,
} from '@/api/generated/model'
import {
  brandingFixture,
  companyFixtures,
  groupSettingsFixture,
  meFixtures,
  problem,
  superAdminAssignment,
  userFixtures,
} from '@/test/fixtures'

/** A problem+json response, as the API sends errors. */
export function problemResponse(status: number, code: string, headers?: Record<string, string>) {
  return HttpResponse.json(problem(status, code), {
    status,
    headers: { 'Content-Type': 'application/problem+json', ...headers },
  })
}

/** Makes `/me` answer 401: no session. */
export const signedOut = http.get('/api/v1/me', () => problemResponse(401, 'UNAUTHENTICATED'))

/** Makes `/me` answer with the given user. */
export function signedInAs(me: MeResponse) {
  return http.get('/api/v1/me', () => HttpResponse.json<MeResponse>(me))
}

/**
 * Default request handlers shared by every test: a healthy API and a signed-in Group Super Admin.
 * Tests add or override handlers with `server.use(...)`. Unhandled requests fail the test (see
 * setup.ts). Response bodies use the generated API types, so they follow the contract.
 */
export const handlers: AnyHandler[] = [
  http.get('/api/health', () => HttpResponse.json<HealthResponse>({ status: 'ok' })),
  signedInAs(meFixtures.superAdmin),
  http.post('/api/v1/auth/login', () =>
    HttpResponse.json<LoginResponse>({ status: 'signed_in', user: meFixtures.superAdmin.user }),
  ),
  http.post('/api/v1/auth/logout', () => new HttpResponse(null, { status: 204 })),
  http.get('/api/v1/branding', () => HttpResponse.json<Branding>(brandingFixture)),
  http.get('/api/v1/group/settings', () => HttpResponse.json<GroupSettings>(groupSettingsFixture)),
  http.get('/api/v1/group/role-assignments', () =>
    HttpResponse.json<GroupRoleAssignmentList>({
      data: [superAdminAssignment(userFixtures.superAdmin, 'a-1')],
      nextCursor: null,
    }),
  ),
  // Tenant endpoint: the company comes from X-Company-Id (ORG-03).
  http.get('/api/v1/company', ({ request }) => {
    const company = companyFixtures().find(
      (candidate) => candidate.id === request.headers.get('X-Company-Id'),
    )
    return company
      ? HttpResponse.json<Company>(company)
      : problemResponse(
          403,
          request.headers.has('X-Company-Id') ? 'TENANT_FORBIDDEN' : 'TENANT_REQUIRED',
        )
  }),
  // The default user (a Group Super Admin) has no employment: Home hides the Today card (ATT-04).
  http.get('/api/v1/me/attendance/today', () => problemResponse(403, 'NOT_AN_EMPLOYEE')),
  // …so no leave balances on Home either (LEV-06).
  http.get('/api/v1/me/leave/balances', () => problemResponse(403, 'NOT_AN_EMPLOYEE')),
  // …and no reports, so the attendance tab has no "Tim" from the team (ATT-09).
  http.get('/api/v1/me/team', () => HttpResponse.json<TeamList>({ data: [] })),
  // The registered request types (APR-01): leave, its cancellation and attendance corrections.
  http.get('/api/v1/approval-request-types', () =>
    HttpResponse.json<ApprovalRequestTypeList>([
      { type: 'leave_request', module: 'leave' },
      { type: 'leave_cancellation', module: 'leave' },
      { type: 'attendance_correction', module: 'attendance' },
    ]),
  ),
  // The approvals badge (APR-02): nothing waiting, here or in other companies.
  http.get('/api/v1/approvals/summary', () =>
    HttpResponse.json<ApprovalsSummary>({ pending: 0, byType: [], canApprove: true }),
  ),
  http.get('/api/v1/me/approvals/summary', () => HttpResponse.json<MyApprovalsSummary>([])),
  // The bell in the shell (PLT-04): nothing unread.
  http.get('/api/v1/notifications/unread-count', () =>
    HttpResponse.json<NotificationUnreadCount>({ count: 0 }),
  ),
  http.get('/api/v1/group/users', () =>
    HttpResponse.json<UserList>({ data: Object.values(userFixtures), nextCursor: null }),
  ),
]
