import type {
  CreateGroupHolidaysRequest,
  CreateHolidaysRequest,
  Holiday,
  HolidayBatch,
  HolidayCalendar,
  HolidayList,
  SetHolidayObservanceRequest,
  UpdateGroupHolidayRequest,
  UpdateHolidayRequest,
} from '../../src/api/generated/model'
import { problem } from '../../src/test/fixtures'
import {
  companyHolidayFixtures,
  currentYear,
  effectiveCalendar,
  groupHolidayFixtures,
  holidayExclusionFixtures,
} from '../../src/test/fixtures/holidays'
import type { MockApi, MockResponse } from './api'
import { problemResponse } from './api'

/** The holiday state of the mock: this year's and next year's fixtures. */
export function defaultHolidays() {
  const year = currentYear()
  const group = [...groupHolidayFixtures(year), ...groupHolidayFixtures(year + 1)]
  const company = new Map<string, Holiday[]>()
  const exclusions = new Map<string, Map<string, string | null>>()
  for (const y of [year, year + 1]) {
    for (const [companyId, rows] of companyHolidayFixtures(y)) {
      company.set(companyId, [...(company.get(companyId) ?? []), ...rows])
    }
    for (const [companyId, reasons] of holidayExclusionFixtures(y)) {
      exclusions.set(companyId, new Map([...(exclusions.get(companyId) ?? []), ...reasons]))
    }
  }
  return { group, company, exclusions }
}

function datesOf(startDate: string, endDate: string | undefined): string[] {
  const dates: string[] = []
  const end = new Date(`${endDate ?? startDate}T00:00:00Z`)
  for (
    let day = new Date(`${startDate}T00:00:00Z`);
    day <= end;
    day.setUTCDate(day.getUTCDate() + 1)
  ) {
    dates.push(day.toISOString().slice(0, 10))
  }
  return dates
}

function newId(index: number): string {
  return `01938000-0000-7000-8000-e${String(Date.now()).slice(-6)}${String(index).padStart(5, '0')}`
}

/**
 * Holidays (ATT-01): the group calendar (group context), and each company's effective calendar
 * with observance, company holidays, archive and restore. Ranges and duplicates are checked like
 * the API (all or nothing, `meta.dates`).
 */
export function registerHolidays(api: MockApi): void {
  const yearOf = (url: URL) => Number(url.searchParams.get('year') ?? currentYear())
  const create = (
    rows: Holiday[],
    input: { name: string; startDate: string; endDate?: string },
    type: Holiday['type'],
    scope: Holiday['scope'],
  ): MockResponse => {
    if (input.endDate && input.endDate < input.startDate) {
      return {
        status: 422,
        json: {
          ...problem(422, 'HOLIDAY_RANGE_INVALID'),
          errors: [{ path: 'endDate', code: 'HOLIDAY_RANGE_INVALID', message: 'invalid' }],
        },
      }
    }
    const dates = datesOf(input.startDate, input.endDate)
    if (dates.length > 31) {
      return {
        status: 422,
        json: {
          ...problem(422, 'HOLIDAY_RANGE_TOO_LONG'),
          errors: [{ path: 'endDate', code: 'HOLIDAY_RANGE_TOO_LONG', message: 'too long' }],
        },
      }
    }
    const clashes = dates.filter((date) =>
      rows.some(
        (row) =>
          !row.archivedAt &&
          row.date === date &&
          row.name.toLowerCase() === input.name.toLowerCase(),
      ),
    )
    if (clashes.length > 0) {
      return {
        status: 422,
        json: {
          ...problem(422, 'HOLIDAY_DUPLICATE'),
          errors: [{ path: 'name', code: 'HOLIDAY_DUPLICATE', message: clashes.join(', ') }],
          meta: { dates: clashes },
        },
      }
    }
    const now = new Date().toISOString()
    const created = dates.map(
      (date, index): Holiday => ({
        id: newId(index),
        date,
        name: input.name,
        type,
        scope,
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
      }),
    )
    rows.push(...created)
    rows.sort((a, b) => a.date.localeCompare(b.date))
    return { status: 201, json: { data: created } satisfies HolidayBatch }
  }
  const lifecycle = (row: Holiday | undefined, action: 'archive' | 'restore'): MockResponse => {
    if (!row) return problemResponse(404, 'NOT_FOUND')
    if (action === 'archive' && row.archivedAt)
      return problemResponse(409, 'HOLIDAY_ALREADY_ARCHIVED')
    if (action === 'restore' && !row.archivedAt) return problemResponse(409, 'HOLIDAY_NOT_ARCHIVED')
    row.archivedAt = action === 'archive' ? new Date().toISOString() : null
    row.updatedAt = new Date().toISOString()
    return { json: row satisfies Holiday }
  }
  const companyRows = (companyId: string) => {
    const rows = api.holidays.company.get(companyId) ?? []
    api.holidays.company.set(companyId, rows)
    return rows
  }

  api.on('GET', '/api/v1/group/holidays', ({ url }) =>
    api.requireGroup('attendance.national_holiday.manage', () => {
      const year = yearOf(url)
      const includeArchived = url.searchParams.get('includeArchived') === 'true'
      const data = api.holidays.group.filter(
        (row) => row.date.startsWith(`${year}-`) && (includeArchived || !row.archivedAt),
      )
      return { json: { year, data } satisfies HolidayList }
    }),
  )
  api.on('POST', '/api/v1/group/holidays', ({ body }) =>
    api.requireGroup('attendance.national_holiday.manage', () => {
      const input = body as CreateGroupHolidaysRequest
      return create(api.holidays.group, input, input.type, 'group')
    }),
  )
  api.on('PATCH', '/api/v1/group/holidays/:id', ({ params, body }) =>
    api.requireGroup('attendance.national_holiday.manage', () => {
      const row = api.holidays.group.find((candidate) => candidate.id === params.id)
      if (!row) return problemResponse(404, 'NOT_FOUND')
      Object.assign(row, body as UpdateGroupHolidayRequest, { updatedAt: new Date().toISOString() })
      return { json: row satisfies Holiday }
    }),
  )
  for (const action of ['archive', 'restore'] as const) {
    api.on('POST', `/api/v1/group/holidays/:id/${action}`, ({ params }) =>
      api.requireGroup('attendance.national_holiday.manage', () =>
        lifecycle(
          api.holidays.group.find((candidate) => candidate.id === params.id),
          action,
        ),
      ),
    )
    api.on('POST', `/api/v1/holidays/:id/${action}`, (request) =>
      api.requireTenant(request, 'attendance.holiday.manage', (companyId) =>
        lifecycle(
          companyRows(companyId).find((candidate) => candidate.id === request.params.id),
          action,
        ),
      ),
    )
  }

  api.on('GET', '/api/v1/holidays', (request) =>
    api.requireTenant(request, 'attendance.holiday.read', (companyId) => {
      const year = yearOf(request.url)
      const includeArchived = request.url.searchParams.get('includeArchived') === 'true'
      const inYear = (row: Holiday) => row.date.startsWith(`${year}-`)
      const data = effectiveCalendar(
        api.holidays.group.filter(inYear),
        companyRows(companyId).filter(inYear),
        api.holidays.exclusions.get(companyId) ?? new Map(),
        includeArchived,
      )
      return { json: { year, data } satisfies HolidayCalendar }
    }),
  )
  api.on('POST', '/api/v1/holidays', (request) =>
    api.requireTenant(request, 'attendance.holiday.manage', (companyId) =>
      create(companyRows(companyId), request.body as CreateHolidaysRequest, 'company', 'company'),
    ),
  )
  api.on('PATCH', '/api/v1/holidays/:id', (request) =>
    api.requireTenant(request, 'attendance.holiday.manage', (companyId) => {
      const row = companyRows(companyId).find((candidate) => candidate.id === request.params.id)
      if (!row) return problemResponse(404, 'NOT_FOUND')
      Object.assign(row, request.body as UpdateHolidayRequest, {
        updatedAt: new Date().toISOString(),
      })
      return { json: row satisfies Holiday }
    }),
  )
  api.on('PUT', '/api/v1/holidays/:id/observance', (request) =>
    api.requireTenant(request, 'attendance.holiday.manage', (companyId) => {
      const row = api.holidays.group.find((candidate) => candidate.id === request.params.id)
      if (!row || row.archivedAt) return problemResponse(404, 'NOT_FOUND')
      const { observed, reason } = request.body as SetHolidayObservanceRequest
      const reasons = api.holidays.exclusions.get(companyId) ?? new Map<string, string | null>()
      if (observed) reasons.delete(row.id)
      else reasons.set(row.id, reason ?? null)
      api.holidays.exclusions.set(companyId, reasons)
      return { status: 204 }
    }),
  )
}
