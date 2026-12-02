import type {
  CreateJobLevelRequest,
  CreatePositionRequest,
  JobLevel,
  JobLevelList,
  Position,
  PositionList,
  UpdateJobLevelRequest,
  UpdatePositionRequest,
} from '../../src/api/generated/model'
import { problem } from '../../src/test/fixtures'
import type { MockApi, MockRequest, MockResponse } from './api'
import { problemResponse } from './api'
import { fieldProblem } from './mock-work-locations'

function newId(): string {
  return `01938000-0000-7000-8000-${String(Date.now()).slice(-12).padStart(12, '0')}`
}

/** Positions and job levels (ORG-06). */
export function registerPositions(api: MockApi): void {
  const levelsOf = (companyId: string) => api.jobLevels.get(companyId) ?? []
  const positionsOf = (companyId: string) => api.positions.get(companyId) ?? []
  const includeArchived = (request: MockRequest) =>
    request.url.searchParams.get('includeArchived') === 'true'

  const refs = (
    companyId: string,
    departmentId: string | null | undefined,
    jobLevelId: string | null | undefined,
  ): Pick<Position, 'department' | 'jobLevel'> | MockResponse => {
    const department = departmentId
      ? api.departments.get(companyId)?.find((candidate) => candidate.id === departmentId)
      : undefined
    if (departmentId && !department) return fieldProblem('DEPARTMENT_NOT_FOUND', 'departmentId')
    if (department?.archivedAt) return fieldProblem('DEPARTMENT_ARCHIVED', 'departmentId')
    const level = jobLevelId
      ? levelsOf(companyId).find((candidate) => candidate.id === jobLevelId)
      : undefined
    if (jobLevelId && !level) return fieldProblem('JOB_LEVEL_NOT_FOUND', 'jobLevelId')
    if (level?.archivedAt) return fieldProblem('JOB_LEVEL_ARCHIVED', 'jobLevelId')
    return {
      department: department
        ? { id: department.id, code: department.code, name: department.name, archived: false }
        : null,
      jobLevel: level
        ? { id: level.id, name: level.name, rank: level.rank, archived: false }
        : null,
    }
  }
  const isResponse = (value: object): value is MockResponse => 'status' in value

  api.on('GET', '/api/v1/job-levels', (request) =>
    api.requireTenant(request, 'org.position.read', (companyId) => ({
      json: {
        data: levelsOf(companyId)
          .filter((level) => includeArchived(request) || !level.archivedAt)
          .sort((a, b) => a.rank - b.rank),
      } satisfies JobLevelList,
    })),
  )
  api.on('POST', '/api/v1/job-levels', (request) =>
    api.requireTenant(request, 'org.position.manage', (companyId) => {
      const input = request.body as CreateJobLevelRequest
      if (
        levelsOf(companyId).some((level) => level.name.toLowerCase() === input.name.toLowerCase())
      ) {
        return fieldProblem('JOB_LEVEL_NAME_TAKEN', 'name')
      }
      const now = new Date().toISOString()
      const created: JobLevel = {
        id: newId(),
        name: input.name,
        rank: input.rank,
        archivedAt: null,
        createdAt: now,
        createdBy: null,
        updatedAt: now,
        updatedBy: null,
      }
      api.jobLevels.set(companyId, [...levelsOf(companyId), created])
      return { status: 201, json: created satisfies JobLevel }
    }),
  )
  api.on('PATCH', '/api/v1/job-levels/:id', (request) =>
    api.requireTenant(request, 'org.position.manage', (companyId) => {
      const level = levelsOf(companyId).find((candidate) => candidate.id === request.params.id)
      if (!level) return problemResponse(404, 'NOT_FOUND')
      Object.assign(level, request.body as UpdateJobLevelRequest)
      return { json: level satisfies JobLevel }
    }),
  )
  api.on('GET', '/api/v1/positions', (request) =>
    api.requireTenant(request, 'org.position.read', (companyId) => {
      const query = (request.url.searchParams.get('query') ?? '').toLowerCase()
      const departmentId = request.url.searchParams.get('departmentId')
      const data = positionsOf(companyId)
        .filter(
          (position) =>
            (includeArchived(request) || !position.archivedAt) &&
            (!departmentId || position.departmentId === departmentId) &&
            (!query ||
              position.title.toLowerCase().includes(query) ||
              position.code.toLowerCase().includes(query)),
        )
        .sort((a, b) => a.title.localeCompare(b.title))
      return { json: { data, nextCursor: null } satisfies PositionList }
    }),
  )
  api.on('POST', '/api/v1/positions', (request) =>
    api.requireTenant(request, 'org.position.manage', (companyId) => {
      const input = request.body as CreatePositionRequest
      const code = input.code.toUpperCase()
      if (positionsOf(companyId).some((position) => position.code === code)) {
        return fieldProblem('POSITION_CODE_TAKEN', 'code')
      }
      const linked = refs(companyId, input.departmentId, input.jobLevelId)
      if (isResponse(linked)) return linked
      const now = new Date().toISOString()
      const created: Position = {
        id: newId(),
        title: input.title,
        code,
        departmentId: input.departmentId ?? null,
        jobLevelId: input.jobLevelId ?? null,
        ...linked,
        archivedAt: null,
        createdAt: now,
        createdBy: null,
        updatedAt: now,
        updatedBy: null,
      }
      api.positions.set(companyId, [...positionsOf(companyId), created])
      return { status: 201, json: created satisfies Position }
    }),
  )
  api.on('PATCH', '/api/v1/positions/:id', (request) =>
    api.requireTenant(request, 'org.position.manage', (companyId) => {
      const position = positionsOf(companyId).find(
        (candidate) => candidate.id === request.params.id,
      )
      if (!position) return problemResponse(404, 'NOT_FOUND')
      const changes = request.body as UpdatePositionRequest
      const linked = refs(
        companyId,
        changes.departmentId === undefined ? position.departmentId : changes.departmentId,
        changes.jobLevelId === undefined ? position.jobLevelId : changes.jobLevelId,
      )
      if (isResponse(linked)) return linked
      Object.assign(position, changes, linked)
      return { json: position satisfies Position }
    }),
  )

  for (const [path, list, permission] of [
    ['/api/v1/positions', 'positions', 'POSITION'],
    ['/api/v1/job-levels', 'jobLevels', 'JOB_LEVEL'],
  ] as const) {
    api.on('POST', `${path}/:id/archive`, (request) =>
      api.requireTenant(request, 'org.position.manage', (companyId) => {
        const items: (Position | JobLevel)[] = api[list].get(companyId) ?? []
        const item = items.find((candidate) => candidate.id === request.params.id)
        if (!item) return problemResponse(404, 'NOT_FOUND')
        if (item.archivedAt) return problemResponse(409, `${permission}_ALREADY_ARCHIVED`)
        const activeEmployees = api.activeEmployeesIn(
          companyId,
          list === 'positions' ? { positionId: item.id } : { jobLevelId: item.id },
        )
        if (activeEmployees > 0) {
          return {
            status: 409,
            json: { ...problem(409, `${permission}_IN_USE`), activeEmployees },
          }
        }
        item.archivedAt = new Date().toISOString()
        return { json: item }
      }),
    )
    api.on('POST', `${path}/:id/restore`, (request) =>
      api.requireTenant(request, 'org.position.manage', (companyId) => {
        const items: (Position | JobLevel)[] = api[list].get(companyId) ?? []
        const item = items.find((candidate) => candidate.id === request.params.id)
        if (!item) return problemResponse(404, 'NOT_FOUND')
        if (!item.archivedAt) return problemResponse(409, `${permission}_NOT_ARCHIVED`)
        item.archivedAt = null
        return { json: item }
      }),
    )
  }
}
