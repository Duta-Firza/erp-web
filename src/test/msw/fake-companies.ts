import { HttpResponse, http } from 'msw'
import type {
  ArchiveCompanyRequest,
  AssignCompanyAdminRequest,
  Company,
  CompanyAdmin,
  CompanyAdminList,
  CompanyList,
  CreateCompanyRequest,
  UpdateCompanyRequest,
} from '@/api/generated/model'
import {
  companyAdmin,
  companyFixtures,
  companySummary,
  problem,
  userFixtures,
} from '@/test/fixtures'
import { server } from './server'

function fieldProblem(code: string, path: string) {
  return HttpResponse.json(
    { ...problem(422, code), errors: [{ path, code, message: code }] },
    { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

function plainProblem(status: number, code: string) {
  return HttpResponse.json(problem(status, code), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

/**
 * A small in-memory version of the ORG-02 endpoints for component tests: companies with search
 * and status filters, create, update, archive, unarchive and Company Admins. Returns the state so
 * tests can assert on the requests.
 */
export function fakeCompaniesApi() {
  const state = {
    companies: companyFixtures(),
    admins: new Map<string, CompanyAdmin[]>([
      [companyFixtures()[1]?.id ?? '', [companyAdmin(userFixtures.companyAdmin, 'ca-1')]],
    ]),
    creates: [] as CreateCompanyRequest[],
    updates: [] as UpdateCompanyRequest[],
    archives: [] as ArchiveCompanyRequest[],
    assigns: [] as AssignCompanyAdminRequest[],
    removals: [] as string[],
  }
  const find = (id: unknown) => state.companies.find((company) => company.id === id)

  server.use(
    http.get('/api/v1/group/companies', ({ request }) => {
      const url = new URL(request.url)
      const query = url.searchParams.get('query')?.toLowerCase() ?? ''
      const status = url.searchParams.get('status')
      const data = state.companies
        .filter(
          (company) =>
            (!query ||
              company.code.toLowerCase().includes(query) ||
              company.displayName.toLowerCase().includes(query) ||
              company.legalName.toLowerCase().includes(query)) &&
            (!status || company.status === status),
        )
        .map(companySummary)
      return HttpResponse.json<CompanyList>({ data, nextCursor: null })
    }),
    http.post('/api/v1/group/companies', async ({ request }) => {
      const body = (await request.json()) as CreateCompanyRequest
      state.creates.push(body)
      if (state.companies.some((company) => company.code === body.code)) {
        return fieldProblem('COMPANY_CODE_TAKEN', 'code')
      }
      if (body.code === 'ADMIN') return fieldProblem('COMPANY_CODE_RESERVED', 'code')
      const template = companyFixtures()[1] as Company
      const created: Company = {
        ...template,
        id: `01938000-0000-7000-8000-0000000000${(state.companies.length + 1).toString(16).padStart(2, '0')}`,
        code: body.code,
        legalName: body.legalName,
        displayName: body.displayName,
        brandColor: body.brandColor ?? null,
        defaultTimezone: body.defaultTimezone ?? 'Asia/Jakarta',
        address: body.address ?? null,
        taxId: body.taxId ?? null,
        parentCompanyId: body.parentCompanyId ?? null,
        parent: null,
        children: [],
      }
      state.companies.push(created)
      return HttpResponse.json<Company>(created, { status: 201 })
    }),
    http.get('/api/v1/group/companies/:id', ({ params }) => {
      const company = find(params.id)
      return company ? HttpResponse.json<Company>(company) : plainProblem(404, 'NOT_FOUND')
    }),
    http.patch('/api/v1/group/companies/:id', async ({ params, request }) => {
      const company = find(params.id)
      if (!company) return plainProblem(404, 'NOT_FOUND')
      const body = (await request.json()) as UpdateCompanyRequest
      state.updates.push(body)
      if (body.parentCompanyId && body.parentCompanyId === company.id) {
        return fieldProblem('COMPANY_PARENT_CYCLE', 'parentCompanyId')
      }
      const { code: _code, ...fields } = body
      Object.assign(company, fields, { updatedAt: '2026-12-02T04:00:00Z' })
      return HttpResponse.json<Company>(company)
    }),
    http.post('/api/v1/group/companies/:id/archive', async ({ params, request }) => {
      const company = find(params.id)
      if (!company) return plainProblem(404, 'NOT_FOUND')
      const body = (await request.json()) as ArchiveCompanyRequest
      state.archives.push(body)
      if (body.confirmCode !== company.code) {
        return fieldProblem('COMPANY_CONFIRM_CODE_MISMATCH', 'confirmCode')
      }
      Object.assign(company, { status: 'archived', archivedAt: '2026-12-02T05:00:00Z' })
      return HttpResponse.json<Company>(company)
    }),
    http.post('/api/v1/group/companies/:id/unarchive', ({ params }) => {
      const company = find(params.id)
      if (!company) return plainProblem(404, 'NOT_FOUND')
      Object.assign(company, { status: 'active', archivedAt: null, archivedBy: null })
      return HttpResponse.json<Company>(company)
    }),
    http.get('/api/v1/group/companies/:id/admins', ({ params }) =>
      HttpResponse.json<CompanyAdminList>({
        data: state.admins.get(String(params.id)) ?? [],
        nextCursor: null,
      }),
    ),
    http.post('/api/v1/group/companies/:id/admins', async ({ params, request }) => {
      const body = (await request.json()) as AssignCompanyAdminRequest
      state.assigns.push(body)
      const user = Object.values(userFixtures).find((candidate) => candidate.id === body.userId)
      if (!user) return fieldProblem('USER_NOT_FOUND', 'userId')
      const list = state.admins.get(String(params.id)) ?? []
      const created = companyAdmin(user, `ca-${list.length + 2}`)
      state.admins.set(String(params.id), [...list, created])
      return HttpResponse.json<CompanyAdmin>(created, { status: 201 })
    }),
    http.delete('/api/v1/group/companies/:id/admins/:userId', ({ params }) => {
      const list = state.admins.get(String(params.id)) ?? []
      state.removals.push(String(params.userId))
      state.admins.set(
        String(params.id),
        list.filter((admin) => admin.user.id !== params.userId),
      )
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return state
}
