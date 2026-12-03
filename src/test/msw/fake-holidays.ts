import { HttpResponse, http } from 'msw'
import type {
  CreateGroupHolidaysRequest,
  CreateHolidaysRequest,
  Holiday,
  HolidayBatch,
  HolidayCalendar,
  HolidayList,
  SetHolidayObservanceRequest,
} from '@/api/generated/model'
import { daysBetween } from '@/modules/attendance/dates'
import { ids, problem } from '@/test/fixtures'
import {
  companyHolidayFixtures,
  effectiveCalendar,
  groupHolidayFixtures,
  holidayExclusionFixtures,
} from '@/test/fixtures/holidays'
import { server } from './server'

/** The calendar year these fakes answer for when no `year` is asked (fixed for stable tests). */
export const FAKE_YEAR = 2027

function problemJson(status: number, code: string, extra: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { ...problem(status, code), ...extra },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

/**
 * A small in-memory version of the ATT-01 endpoints for component tests, for DF: the effective
 * calendar, company holidays, observance, and the group calendar. Returns the state so tests can
 * assert on the requests.
 */
export function fakeHolidaysApi() {
  const state = {
    group: groupHolidayFixtures(FAKE_YEAR),
    company: companyHolidayFixtures(FAKE_YEAR).get(ids.df) ?? [],
    exclusions: holidayExclusionFixtures(FAKE_YEAR).get(ids.df) ?? new Map<string, string | null>(),
    creates: [] as CreateHolidaysRequest[],
    groupCreates: [] as CreateGroupHolidaysRequest[],
    observances: [] as { id: string; body: SetHolidayObservanceRequest }[],
  }
  const yearOf = (request: Request) =>
    Number(new URL(request.url).searchParams.get('year') ?? FAKE_YEAR)
  const create = (
    rows: Holiday[],
    body: { name: string; startDate: string; endDate?: string },
    type: Holiday['type'],
    scope: Holiday['scope'],
  ) => {
    const dates = daysBetween(body.startDate, body.endDate)
    if (dates.length > 31) {
      return problemJson(422, 'HOLIDAY_RANGE_TOO_LONG', {
        errors: [{ path: 'endDate', code: 'HOLIDAY_RANGE_TOO_LONG', message: 'too long' }],
      })
    }
    const clashes = dates.filter((date) =>
      rows.some((row) => !row.archivedAt && row.date === date && row.name === body.name),
    )
    if (clashes.length > 0) {
      return problemJson(422, 'HOLIDAY_DUPLICATE', {
        errors: [{ path: 'name', code: 'HOLIDAY_DUPLICATE', message: clashes.join(', ') }],
        meta: { dates: clashes },
      })
    }
    const created = dates.map(
      (date, index): Holiday => ({
        id: `01938000-0000-7000-8000-f${String(Date.now()).slice(-6)}${String(index).padStart(5, '0')}`,
        date,
        name: body.name,
        type,
        scope,
        archivedAt: null,
        createdAt: '2026-12-03T02:00:00Z',
        updatedAt: '2026-12-03T02:00:00Z',
      }),
    )
    rows.push(...created)
    rows.sort((a, b) => a.date.localeCompare(b.date))
    return HttpResponse.json<HolidayBatch>({ data: created }, { status: 201 })
  }

  server.use(
    http.get('/api/v1/holidays', ({ request }) => {
      const year = yearOf(request)
      const includeArchived = new URL(request.url).searchParams.get('includeArchived') === 'true'
      const inYear = (row: Holiday) => row.date.startsWith(`${year}-`)
      return HttpResponse.json<HolidayCalendar>({
        year,
        data: effectiveCalendar(
          state.group.filter(inYear),
          state.company.filter(inYear),
          state.exclusions,
          includeArchived,
        ),
      })
    }),
    http.post('/api/v1/holidays', async ({ request }) => {
      const body = (await request.json()) as CreateHolidaysRequest
      state.creates.push(body)
      return create(state.company, body, 'company', 'company')
    }),
    http.put('/api/v1/holidays/:id/observance', async ({ params, request }) => {
      const body = (await request.json()) as SetHolidayObservanceRequest
      const id = String(params.id)
      state.observances.push({ id, body })
      if (body.observed) state.exclusions.delete(id)
      else state.exclusions.set(id, body.reason ?? null)
      return new HttpResponse(null, { status: 204 })
    }),
    http.post('/api/v1/holidays/:id/archive', ({ params }) => {
      const row = state.company.find((candidate) => candidate.id === params.id)
      if (!row) return problemJson(404, 'NOT_FOUND')
      row.archivedAt = '2026-12-03T03:00:00Z'
      return HttpResponse.json<Holiday>(row)
    }),
    http.post('/api/v1/holidays/:id/restore', ({ params }) => {
      const row = state.company.find((candidate) => candidate.id === params.id)
      if (!row) return problemJson(404, 'NOT_FOUND')
      row.archivedAt = null
      return HttpResponse.json<Holiday>(row)
    }),
    http.get('/api/v1/group/holidays', ({ request }) => {
      const year = yearOf(request)
      const includeArchived = new URL(request.url).searchParams.get('includeArchived') === 'true'
      return HttpResponse.json<HolidayList>({
        year,
        data: state.group.filter(
          (row) => row.date.startsWith(`${year}-`) && (includeArchived || !row.archivedAt),
        ),
      })
    }),
    http.post('/api/v1/group/holidays', async ({ request }) => {
      const body = (await request.json()) as CreateGroupHolidaysRequest
      state.groupCreates.push(body)
      return create(state.group, body, body.type, 'group')
    }),
  )
  return state
}
