import { HttpResponse, http } from 'msw'
import type {
  CompanyMemberRoles,
  CompanyRoleAssignment,
  CompanyRoleAssignmentList,
  CreateCompanyRoleAssignmentRequest,
} from '@/api/generated/model'
import { ids, problem, userFixtures } from '@/test/fixtures'
import { server } from './server'

function problemJson(status: number, code: string, path?: string) {
  return HttpResponse.json(
    path
      ? { ...problem(status, code), errors: [{ path, code, message: code }] }
      : problem(status, code),
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

/**
 * The company role endpoints (IAM-05) for one company, in memory: Siti is Company Admin and
 * Budi is HR Admin. Members are the people with a role (employments arrive with PPL-01).
 */
export function fakeRoleAssignmentsApi() {
  const state = {
    members: [
      {
        user: userFixtures.companyAdmin,
        roles: [{ id: 'ra-1', roleCode: 'company_admin', createdAt: '2026-12-01T03:00:00Z' }],
      },
      {
        user: userFixtures.employee,
        roles: [{ id: 'ra-2', roleCode: 'hr_admin', createdAt: '2026-12-01T04:00:00Z' }],
      },
    ] as CompanyMemberRoles[],
    creates: [] as CreateCompanyRoleAssignmentRequest[],
    deletes: [] as string[],
    companyIds: [] as (string | null)[],
  }
  let next = 3
  server.use(
    http.get('/api/v1/role-assignments', ({ request }) => {
      state.companyIds.push(request.headers.get('X-Company-Id'))
      const role = new URL(request.url).searchParams.get('roleCode')
      const data = state.members.filter(
        (member) => !role || member.roles.some((held) => held.roleCode === role),
      )
      return HttpResponse.json<CompanyRoleAssignmentList>({ data, nextCursor: null })
    }),
    http.post('/api/v1/role-assignments', async ({ request }) => {
      const body = (await request.json()) as CreateCompanyRoleAssignmentRequest
      state.creates.push(body)
      const member = state.members.find((candidate) => candidate.user.id === body.userId)
      if (!member) return problemJson(422, 'USER_NOT_MEMBER', 'userId')
      if (member.roles.some((held) => held.roleCode === body.roleCode)) {
        return problemJson(409, 'ROLE_ALREADY_ASSIGNED')
      }
      const held = {
        id: `ra-${next++}`,
        roleCode: body.roleCode,
        createdAt: '2026-12-02T05:00:00Z',
      }
      member.roles.push(held)
      return HttpResponse.json<CompanyRoleAssignment>(
        { ...held, user: member.user, createdBy: ids.superAdmin },
        { status: 201 },
      )
    }),
    http.delete('/api/v1/role-assignments/:id', ({ params }) => {
      const admins = state.members.filter((member) =>
        member.roles.some((held) => held.roleCode === 'company_admin'),
      )
      const target = state.members.find((member) =>
        member.roles.some((held) => held.id === params.id),
      )
      if (!target) return problemJson(404, 'NOT_FOUND')
      const role = target.roles.find((held) => held.id === params.id)
      if (role?.roleCode === 'company_admin' && admins.length === 1) {
        return problemJson(409, 'LAST_COMPANY_ADMIN')
      }
      state.deletes.push(String(params.id))
      target.roles = target.roles.filter((held) => held.id !== params.id)
      state.members = state.members.filter((member) => member.roles.length > 0)
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return state
}
