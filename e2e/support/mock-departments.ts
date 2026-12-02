import type {
  CreateDepartmentRequest,
  Department,
  DepartmentList,
  UpdateDepartmentRequest,
} from '../../src/api/generated/model'
import { problem } from '../../src/test/fixtures'
import type { MockApi } from './api'
import { problemResponse } from './api'
import { fieldProblem } from './mock-work-locations'

/** Departments (ORG-05): flat list, create, update (move), archive with in-use counts, restore. */
export function registerDepartments(api: MockApi): void {
  const listOf = (companyId: string) => api.departments.get(companyId) ?? []
  const find = (companyId: string, id: string | undefined) =>
    listOf(companyId).find((department) => department.id === id)
  const isUnder = (companyId: string, id: string, ancestorId: string): boolean => {
    let current = find(companyId, id)
    const seen = new Set<string>()
    while (current?.parentId && !seen.has(current.id)) {
      if (current.parentId === ancestorId) return true
      seen.add(current.id)
      current = find(companyId, current.parentId)
    }
    return false
  }
  const checkParent = (companyId: string, parentId: string | null | undefined) => {
    if (!parentId) return undefined
    const parent = find(companyId, parentId)
    if (!parent) return fieldProblem('DEPARTMENT_PARENT_NOT_FOUND', 'parentId')
    if (parent.archivedAt) return fieldProblem('DEPARTMENT_PARENT_ARCHIVED', 'parentId')
    return undefined
  }

  api.on('GET', '/api/v1/departments', (request) =>
    api.requireTenant(request, 'org.department.read', (companyId) => {
      const includeArchived = request.url.searchParams.get('includeArchived') === 'true'
      const data = listOf(companyId)
        .filter((department) => includeArchived || !department.archivedAt)
        .sort((a, b) => a.name.localeCompare(b.name))
      return { json: { data } satisfies DepartmentList }
    }),
  )
  api.on('POST', '/api/v1/departments', (request) =>
    api.requireTenant(request, 'org.department.manage', (companyId) => {
      const input = request.body as CreateDepartmentRequest
      const code = input.code.toUpperCase()
      if (listOf(companyId).some((department) => department.code === code)) {
        return fieldProblem('DEPARTMENT_CODE_TAKEN', 'code')
      }
      const parentProblem = checkParent(companyId, input.parentId)
      if (parentProblem) return parentProblem
      const now = new Date().toISOString()
      const created: Department = {
        id: `01938000-0000-7000-8000-${String(Date.now()).slice(-12).padStart(12, '0')}`,
        code,
        name: input.name,
        parentId: input.parentId ?? null,
        headEmployeeId: null,
        head: null,
        archivedAt: null,
        createdAt: now,
        createdBy: api.me?.user.id ?? null,
        updatedAt: now,
        updatedBy: api.me?.user.id ?? null,
      }
      api.departments.set(companyId, [...listOf(companyId), created])
      return { status: 201, json: created satisfies Department }
    }),
  )
  api.on('PATCH', '/api/v1/departments/:id', (request) =>
    api.requireTenant(request, 'org.department.manage', (companyId) => {
      const department = find(companyId, request.params.id)
      if (!department) return problemResponse(404, 'NOT_FOUND')
      const changes = request.body as UpdateDepartmentRequest
      if (changes.code) {
        const code = changes.code.toUpperCase()
        if (listOf(companyId).some((other) => other.code === code && other.id !== department.id)) {
          return fieldProblem('DEPARTMENT_CODE_TAKEN', 'code')
        }
        changes.code = code
      }
      if (changes.parentId !== undefined && changes.parentId !== null) {
        if (
          changes.parentId === department.id ||
          isUnder(companyId, changes.parentId, department.id)
        ) {
          return fieldProblem('DEPARTMENT_PARENT_CYCLE', 'parentId')
        }
        const parentProblem = checkParent(companyId, changes.parentId)
        if (parentProblem) return parentProblem
      }
      if (changes.headEmployeeId !== undefined) {
        const head = changes.headEmployeeId
          ? api.employees.get(companyId)?.find((employee) => employee.id === changes.headEmployeeId)
          : undefined
        if (changes.headEmployeeId && (!head || head.status !== 'active')) {
          return fieldProblem('DEPARTMENT_HEAD_INVALID', 'headEmployeeId')
        }
        department.head = head
          ? {
              id: head.id,
              employeeNo: head.employeeNo,
              fullName: head.person.fullName,
              status: head.status,
            }
          : null
      }
      Object.assign(department, changes, { updatedAt: new Date().toISOString() })
      return { json: department satisfies Department }
    }),
  )
  api.on('POST', '/api/v1/departments/:id/archive', (request) =>
    api.requireTenant(request, 'org.department.manage', (companyId) => {
      const department = find(companyId, request.params.id)
      if (!department) return problemResponse(404, 'NOT_FOUND')
      if (department.archivedAt) return problemResponse(409, 'DEPARTMENT_ALREADY_ARCHIVED')
      const activeChildren = listOf(companyId).filter(
        (child) => child.parentId === department.id && !child.archivedAt,
      ).length
      const activeEmployees = api.activeEmployeesIn(companyId, { departmentId: department.id })
      if (activeChildren > 0 || activeEmployees > 0) {
        return {
          status: 409,
          json: { ...problem(409, 'DEPARTMENT_IN_USE'), activeChildren, activeEmployees },
        }
      }
      department.archivedAt = new Date().toISOString()
      return { json: department satisfies Department }
    }),
  )
  api.on('POST', '/api/v1/departments/:id/restore', (request) =>
    api.requireTenant(request, 'org.department.manage', (companyId) => {
      const department = find(companyId, request.params.id)
      if (!department) return problemResponse(404, 'NOT_FOUND')
      if (!department.archivedAt) return problemResponse(409, 'DEPARTMENT_NOT_ARCHIVED')
      const parent = department.parentId ? find(companyId, department.parentId) : undefined
      if (parent?.archivedAt) return problemResponse(409, 'DEPARTMENT_PARENT_ARCHIVED')
      department.archivedAt = null
      return { json: department satisfies Department }
    }),
  )
}
