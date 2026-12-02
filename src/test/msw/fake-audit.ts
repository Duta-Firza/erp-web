import { HttpResponse, http } from 'msw'
import type { AuditLogEntry, AuditLogList } from '@/api/generated/model'
import { auditFixtures, problem } from '@/test/fixtures'
import { server } from './server'

function filtered(entries: AuditLogEntry[], url: URL, group: boolean) {
  const params = url.searchParams
  return entries.filter(
    (entry) =>
      (!params.get('entityType') || entry.entityType === params.get('entityType')) &&
      (!params.get('action') || entry.action === params.get('action')) &&
      (!params.get('actorUserId') || entry.actor?.id === params.get('actorUserId')) &&
      (!group ||
        !params.get('companyId') ||
        (params.get('companyId') === 'none'
          ? entry.company === null
          : entry.company?.id === params.get('companyId'))),
  )
}

/**
 * The audit endpoints (PLT-01) in memory, with one entry per page so pagination shows. Records the
 * query strings and `X-Company-Id` headers of the list requests.
 */
export function fakeAuditApi({ pageSize = 2 } = {}) {
  const state = {
    entries: auditFixtures(),
    requests: [] as URLSearchParams[],
    companyIds: [] as (string | null)[],
  }
  const page = (entries: AuditLogEntry[], url: URL) => {
    const start = Number(url.searchParams.get('cursor') ?? 0)
    const data = entries.slice(start, start + pageSize)
    const next = start + pageSize < entries.length ? String(start + pageSize) : null
    return HttpResponse.json<AuditLogList>({ data, nextCursor: next })
  }
  const one = (id: unknown) => {
    const entry = state.entries.find((candidate) => candidate.id === id)
    return entry
      ? HttpResponse.json<AuditLogEntry>(entry)
      : HttpResponse.json(problem(404, 'NOT_FOUND'), {
          status: 404,
          headers: { 'Content-Type': 'application/problem+json' },
        })
  }
  server.use(
    http.get('/api/v1/audit-logs', ({ request }) => {
      const url = new URL(request.url)
      state.requests.push(url.searchParams)
      state.companyIds.push(request.headers.get('X-Company-Id'))
      const own = state.entries.filter((entry) => entry.company !== null)
      return page(filtered(own, url, false), url)
    }),
    http.get('/api/v1/audit-logs/:id', ({ params }) => one(params.id)),
    http.get('/api/v1/group/audit-logs', ({ request }) => {
      const url = new URL(request.url)
      state.requests.push(url.searchParams)
      return page(filtered(state.entries, url, true), url)
    }),
    http.get('/api/v1/group/audit-logs/:id', ({ params }) => one(params.id)),
  )
  return state
}
