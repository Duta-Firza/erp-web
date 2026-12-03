import type {
  CreateWorkLocationRequest,
  ReverseGeocodeRequest,
  ReverseGeocodeResult,
  UpdateWorkLocationRequest,
  WorkLocation,
  WorkLocationList,
} from '../../src/api/generated/model'
import { problem } from '../../src/test/fixtures'
import type { MockApi, MockResponse } from './api'
import { problemResponse } from './api'

/** A 422 with one field error, as the API sends validation problems. */
export function fieldProblem(code: string, path: string): MockResponse {
  return {
    status: 422,
    json: { ...problem(422, code), errors: [{ path, code, message: code }] },
  }
}

/** Work locations (ORG-04): list with search and archived filter, create, update, archive, restore. */
export function registerWorkLocations(api: MockApi): void {
  const listOf = (companyId: string) => api.workLocations.get(companyId) ?? []
  const find = (companyId: string, id: string | undefined) =>
    listOf(companyId).find((location) => location.id === id)
  const codeTaken = (companyId: string, code: string, except?: string) =>
    listOf(companyId).some((location) => location.code === code && location.id !== except)

  api.on('GET', '/api/v1/work-locations', (request) =>
    api.requireTenant(request, 'org.work_location.read', (companyId) => {
      const query = (request.url.searchParams.get('query') ?? '').toLowerCase()
      const includeArchived = request.url.searchParams.get('includeArchived') === 'true'
      const data = listOf(companyId)
        .filter(
          (location) =>
            (includeArchived || !location.archivedAt) &&
            (!query ||
              [location.name, location.code, location.address ?? ''].some((value) =>
                value.toLowerCase().includes(query),
              )),
        )
        .sort((a, b) => a.name.localeCompare(b.name))
      return { json: { data, nextCursor: null } satisfies WorkLocationList }
    }),
  )
  api.on('GET', '/api/v1/work-locations/:id', (request) =>
    api.requireTenant(request, 'org.work_location.read', (companyId) => {
      const location = find(companyId, request.params.id)
      return location
        ? { json: location satisfies WorkLocation }
        : problemResponse(404, 'NOT_FOUND')
    }),
  )
  api.on('POST', '/api/v1/work-locations', (request) =>
    api.requireTenant(request, 'org.work_location.manage', (companyId) => {
      const input = request.body as CreateWorkLocationRequest
      if (codeTaken(companyId, input.code)) return fieldProblem('WORK_LOCATION_CODE_TAKEN', 'code')
      const now = new Date().toISOString()
      const company = api.companies.find((candidate) => candidate.id === companyId)
      const created: WorkLocation = {
        id: `01938000-0000-7000-8000-${String(Date.now()).slice(-12).padStart(12, '0')}`,
        code: input.code,
        name: input.name,
        address: input.address ?? null,
        latitude: input.latitude,
        longitude: input.longitude,
        radiusM: input.radiusM ?? 100,
        timezone: input.timezone ?? company?.defaultTimezone ?? 'Asia/Jakarta',
        archivedAt: null,
        createdAt: now,
        createdBy: api.me?.user.id ?? null,
        updatedAt: now,
        updatedBy: api.me?.user.id ?? null,
      }
      api.workLocations.set(companyId, [...listOf(companyId), created])
      return { status: 201, json: created satisfies WorkLocation }
    }),
  )
  api.on('PATCH', '/api/v1/work-locations/:id', (request) =>
    api.requireTenant(request, 'org.work_location.manage', (companyId) => {
      const location = find(companyId, request.params.id)
      if (!location) return problemResponse(404, 'NOT_FOUND')
      const changes = request.body as UpdateWorkLocationRequest
      if (changes.code && codeTaken(companyId, changes.code, location.id)) {
        return fieldProblem('WORK_LOCATION_CODE_TAKEN', 'code')
      }
      Object.assign(location, changes, { updatedAt: new Date().toISOString() })
      return { json: location satisfies WorkLocation }
    }),
  )
  for (const action of ['archive', 'restore'] as const) {
    api.on('POST', `/api/v1/work-locations/:id/${action}`, (request) =>
      api.requireTenant(request, 'org.work_location.manage', (companyId) => {
        const location = find(companyId, request.params.id)
        if (!location) return problemResponse(404, 'NOT_FOUND')
        if (action === 'archive' && location.archivedAt) {
          return problemResponse(409, 'WORK_LOCATION_ALREADY_ARCHIVED')
        }
        if (action === 'restore' && !location.archivedAt) {
          return problemResponse(409, 'WORK_LOCATION_NOT_ARCHIVED')
        }
        location.archivedAt = action === 'archive' ? new Date().toISOString() : null
        return { json: location satisfies WorkLocation }
      }),
    )
  }

  // ATT-05: the dev provider is `none`, so the mock answers with a fixed address, or 503.
  api.on('POST', '/api/v1/geocoding/reverse', (request) =>
    api.requireTenant(request, 'org.work_location.manage', () => {
      if (!api.geocodingAvailable) return problemResponse(503, 'GEOCODING_UNAVAILABLE')
      const { latitude, longitude } = request.body as ReverseGeocodeRequest
      const address =
        latitude < -6 && latitude > -7 && longitude > 106 && longitude < 107
          ? 'Jl. Jend. Sudirman No. 5, Karet Tengsin, Tanah Abang, Jakarta Pusat'
          : null
      return { json: { address } satisfies ReverseGeocodeResult }
    }),
  )
}
