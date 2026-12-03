import type {
  AddEmployeePositionRequest,
  CreatedEmployee,
  CreateEmployeeRequest,
  Employee,
  EmployeeEmailLookup,
  EmployeeEmailLookupRequest,
  EmployeeList,
  EmployeePosition,
  EndEmployeePositionRequest,
  EndEmploymentRequest,
  UpdateEmployeeRequest,
} from '../../src/api/generated/model'
import { problem } from '../../src/test/fixtures'
import { employeeSummary } from '../../src/test/fixtures/employees'
import type { MockApi, MockResponse } from './api'
import { problemResponse } from './api'
import { fieldProblem } from './mock-work-locations'

function newId(): string {
  return `01938000-0000-7000-8000-${String(Date.now()).slice(-12).padStart(12, '0')}`
}

/** Today in Jakarta (the mock companies' timezone), as `YYYY-MM-DD`. */
function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
}

/** Employees (PPL-01): list, create (new or linked account), update, positions, end, and /me. */
export function registerEmployees(api: MockApi): void {
  const listOf = (companyId: string) => api.employees.get(companyId) ?? []
  const find = (companyId: string, id: string | undefined) =>
    listOf(companyId).find((employee) => employee.id === id)
  const ref = (employee: Employee) => ({
    id: employee.id,
    employeeNo: employee.employeeNo,
    fullName: employee.person.fullName,
    status: employee.status,
  })
  /** Placement fields resolved to their references, or a field problem. */
  const placement = (
    companyId: string,
    input: {
      departmentId?: string | null
      workLocationId?: string | null
      managerEmployeeId?: string | null
    },
    self?: Employee,
  ): Partial<Employee> | MockResponse => {
    const result: Partial<Employee> = {}
    if (input.departmentId !== undefined) {
      const department = input.departmentId
        ? api.departments.get(companyId)?.find((candidate) => candidate.id === input.departmentId)
        : undefined
      if (input.departmentId && !department)
        return fieldProblem('DEPARTMENT_NOT_FOUND', 'departmentId')
      if (department?.archivedAt) return fieldProblem('DEPARTMENT_ARCHIVED', 'departmentId')
      result.departmentId = department?.id ?? null
      result.department = department
        ? { id: department.id, code: department.code, name: department.name, archived: false }
        : null
    }
    if (input.workLocationId !== undefined) {
      const location = input.workLocationId
        ? api.workLocations
            .get(companyId)
            ?.find((candidate) => candidate.id === input.workLocationId)
        : undefined
      if (input.workLocationId && !location) {
        return fieldProblem('WORK_LOCATION_NOT_FOUND', 'workLocationId')
      }
      result.workLocationId = location?.id ?? null
      result.workLocation = location
        ? { id: location.id, code: location.code, name: location.name, archived: false }
        : null
    }
    if (input.managerEmployeeId !== undefined) {
      const manager = input.managerEmployeeId ? find(companyId, input.managerEmployeeId) : undefined
      if (input.managerEmployeeId && (manager?.status !== 'active' || manager.id === self?.id)) {
        return fieldProblem('MANAGER_INVALID', 'managerEmployeeId')
      }
      // A cycle: the new manager reports (directly or not) to this employee.
      let cursor = manager
      const seen = new Set<string>()
      while (self && cursor?.managerEmployeeId && !seen.has(cursor.id)) {
        if (cursor.managerEmployeeId === self.id) {
          return fieldProblem('MANAGER_CYCLE', 'managerEmployeeId')
        }
        seen.add(cursor.id)
        cursor = find(companyId, cursor.managerEmployeeId)
      }
      result.managerEmployeeId = manager?.id ?? null
      result.manager = manager ? ref(manager) : null
    }
    return result
  }
  const isResponse = (value: object): value is MockResponse => 'status' in value
  const positionRef = (companyId: string, positionId: string) => {
    const position = api.positions.get(companyId)?.find((candidate) => candidate.id === positionId)
    return position
      ? {
          id: position.id,
          code: position.code,
          title: position.title,
          archived: Boolean(position.archivedAt),
        }
      : undefined
  }

  api.on('GET', '/api/v1/employees', (request) =>
    api.requireTenant(request, 'people.employee.read', (companyId) => {
      const get = (name: string) => request.url.searchParams.get(name)
      const query = (get('query') ?? '').toLowerCase()
      const data = listOf(companyId)
        .filter(
          (employee) =>
            (!get('status') || employee.status === get('status')) &&
            (!get('departmentId') || employee.departmentId === get('departmentId')) &&
            (!get('employmentType') || employee.employmentType === get('employmentType')) &&
            (!get('managerEmployeeId') ||
              employee.managerEmployeeId === get('managerEmployeeId')) &&
            (!get('accountStatus') || employee.accountStatus === get('accountStatus')) &&
            (!query ||
              [employee.person.fullName, employee.person.email, employee.employeeNo].some((value) =>
                value.toLowerCase().includes(query),
              )),
        )
        .sort((a, b) => a.person.fullName.localeCompare(b.person.fullName))
        .map(employeeSummary)
      return { json: { data, nextCursor: null } satisfies EmployeeList }
    }),
  )
  api.on('POST', '/api/v1/employees/email-lookup', (request) =>
    api.requireTenant(request, 'people.employee.manage', (companyId) => {
      const email = (request.body as EmployeeEmailLookupRequest).email.trim().toLowerCase()
      const active = listOf(companyId).find(
        (employee) => employee.person.email === email && employee.status === 'active',
      )
      if (active) {
        return {
          json: {
            status: 'already_active',
            fullName: active.person.fullName,
          } satisfies EmployeeEmailLookup,
        }
      }
      // Any company's records, or the group's users: the account exists. Nothing else is told.
      const person = [...api.employees.values()]
        .flat()
        .find((employee) => employee.person.email === email)?.person
      const user = api.users.find((candidate) => candidate.email === email)
      const fullName = person?.fullName ?? user?.fullName
      return {
        json: (fullName
          ? { status: 'existing_account', fullName }
          : { status: 'new' }) satisfies EmployeeEmailLookup,
      }
    }),
  )
  api.on('GET', '/api/v1/employees/:id', (request) =>
    api.requireTenant(request, 'people.employee.read', (companyId) => {
      const employee = find(companyId, request.params.id)
      return employee ? { json: employee satisfies Employee } : problemResponse(404, 'NOT_FOUND')
    }),
  )
  api.on('POST', '/api/v1/employees', (request) =>
    api.requireTenant(request, 'people.employee.manage', (companyId) => {
      const input = request.body as CreateEmployeeRequest
      const email = input.email.trim().toLowerCase()
      const existingUser = api.users.find((user) => user.email === email)
      const everyone = [...api.employees.values()].flat()
      const linkedPerson =
        everyone.find((employee) => employee.person.email === email)?.person ??
        (existingUser
          ? {
              id: existingUser.id,
              email,
              fullName: existingUser.fullName,
              phone: null,
              avatarUrl: null,
              accountStatus: 'active' as const,
            }
          : undefined)
      if (
        listOf(companyId).some(
          (employee) => employee.person.email === email && employee.status === 'active',
        )
      ) {
        return problemResponse(409, 'EMPLOYEE_ALREADY_ACTIVE')
      }
      if (
        listOf(companyId).some(
          (employee) => employee.employeeNo === input.employeeNo && employee.status === 'active',
        )
      ) {
        return fieldProblem('EMPLOYEE_NO_TAKEN', 'employeeNo')
      }
      const placed = placement(companyId, {
        departmentId: input.departmentId ?? null,
        workLocationId: input.workLocationId ?? null,
        managerEmployeeId: input.managerEmployeeId ?? null,
      })
      if (isResponse(placed)) return placed
      const positions: EmployeePosition[] = []
      for (const row of input.positions ?? []) {
        const position = positionRef(companyId, row.positionId)
        if (!position) return fieldProblem('POSITION_NOT_FOUND', 'positions')
        positions.push({
          id: newId() + positions.length,
          positionId: position.id,
          position,
          isPrimary: row.isPrimary ?? false,
          startDate: row.startDate ?? input.joinDate,
          endDate: null,
          active: true,
        })
      }
      const now = new Date().toISOString()
      const created: Employee = {
        id: newId(),
        employeeNo: input.employeeNo,
        status: 'active',
        employmentType: input.employmentType,
        workArrangement: input.workArrangement,
        person: linkedPerson ?? {
          id: newId(),
          email,
          fullName: input.fullName,
          phone: input.phone ?? null,
          avatarUrl: null,
          accountStatus: 'active',
        },
        personDataEditable: !linkedPerson,
        departmentId: null,
        department: null,
        managerEmployeeId: null,
        manager: null,
        workLocationId: null,
        workLocation: null,
        ...placed,
        // A new account has no password until it is activated (IAM-03).
        accountStatus: linkedPerson ? 'active' : 'not_invited',
        invitation: null,
        joinDate: input.joinDate,
        contractEndDate: input.contractEndDate ?? null,
        endDate: null,
        endReason: null,
        positions,
        createdAt: now,
        createdBy: api.me?.user.id ?? null,
        updatedAt: now,
        updatedBy: api.me?.user.id ?? null,
      }
      api.employees.set(companyId, [...listOf(companyId), created])
      return {
        status: 201,
        json: {
          ...created,
          linkedExistingAccount: Boolean(linkedPerson),
        } satisfies CreatedEmployee,
      }
    }),
  )
  api.on('PATCH', '/api/v1/employees/:id', (request) =>
    api.requireTenant(request, 'people.employee.manage', (companyId) => {
      const employee = find(companyId, request.params.id)
      if (!employee) return problemResponse(404, 'NOT_FOUND')
      const { fullName, phone, departmentId, workLocationId, managerEmployeeId, ...rest } =
        request.body as UpdateEmployeeRequest
      if ((fullName !== undefined || phone !== undefined) && !employee.personDataEditable) {
        return problemResponse(409, 'PERSON_DATA_LOCKED')
      }
      if (
        rest.employeeNo &&
        listOf(companyId).some(
          (other) =>
            other.id !== employee.id &&
            other.employeeNo === rest.employeeNo &&
            other.status === 'active',
        )
      ) {
        return fieldProblem('EMPLOYEE_NO_TAKEN', 'employeeNo')
      }
      const placed = placement(
        companyId,
        { departmentId, workLocationId, managerEmployeeId },
        employee,
      )
      if (isResponse(placed)) return placed
      Object.assign(employee, rest, placed, { updatedAt: new Date().toISOString() })
      if (fullName !== undefined) employee.person.fullName = fullName
      if (phone !== undefined) employee.person.phone = phone
      return { json: employee satisfies Employee }
    }),
  )
  api.on('POST', '/api/v1/employees/:id/positions', (request) =>
    api.requireTenant(request, 'people.employee.manage', (companyId) => {
      const employee = find(companyId, request.params.id)
      if (!employee) return problemResponse(404, 'NOT_FOUND')
      const input = request.body as AddEmployeePositionRequest
      const position = positionRef(companyId, input.positionId)
      if (!position) return fieldProblem('POSITION_NOT_FOUND', 'positionId')
      const active = employee.positions.filter((held) => held.active)
      if (active.some((held) => held.positionId === input.positionId)) {
        return problemResponse(409, 'POSITION_ALREADY_HELD')
      }
      if (input.isPrimary && active.some((held) => held.isPrimary)) {
        return problemResponse(409, 'PRIMARY_POSITION_EXISTS')
      }
      employee.positions = [
        {
          id: newId(),
          positionId: position.id,
          position,
          isPrimary: input.isPrimary ?? false,
          startDate: input.startDate,
          endDate: null,
          active: true,
        },
        ...employee.positions,
      ]
      return { status: 201, json: employee satisfies Employee }
    }),
  )
  api.on('POST', '/api/v1/employees/:id/positions/:positionId/end', (request) =>
    api.requireTenant(request, 'people.employee.manage', (companyId) => {
      const employee = find(companyId, request.params.id)
      const held = employee?.positions.find(
        (candidate) => candidate.id === request.params.positionId,
      )
      if (!employee || !held) return problemResponse(404, 'NOT_FOUND')
      if (held.endDate) return problemResponse(409, 'EMPLOYEE_POSITION_ALREADY_ENDED')
      const { endDate } = request.body as EndEmployeePositionRequest
      if (endDate < held.startDate) return fieldProblem('POSITION_END_DATE_INVALID', 'endDate')
      held.endDate = endDate
      held.active = endDate > today()
      return { json: employee satisfies Employee }
    }),
  )
  api.on('POST', '/api/v1/employees/:id/end', (request) =>
    api.requireTenant(request, 'people.employee.manage', (companyId) => {
      const employee = find(companyId, request.params.id)
      if (!employee) return problemResponse(404, 'NOT_FOUND')
      if (employee.status === 'ended') return problemResponse(409, 'EMPLOYEE_ENDED')
      const input = request.body as EndEmploymentRequest
      if (input.endDate < employee.joinDate)
        return fieldProblem('EMPLOYEE_END_DATE_INVALID', 'endDate')
      const reports = listOf(companyId).filter(
        (other) => other.managerEmployeeId === employee.id && other.status === 'active',
      )
      if (reports.length > 0 && !input.reassignReportsTo) {
        return {
          status: 409,
          json: { ...problem(409, 'EMPLOYEE_HAS_REPORTS'), activeReports: reports.length },
        }
      }
      if (input.reassignReportsTo) {
        const manager = find(companyId, input.reassignReportsTo)
        if (manager?.status !== 'active' || manager.id === employee.id) {
          return fieldProblem('MANAGER_INVALID', 'reassignReportsTo')
        }
        for (const report of reports) {
          report.managerEmployeeId = manager.id
          report.manager = ref(manager)
        }
      }
      employee.endDate = input.endDate
      employee.endReason = input.endReason
      if (input.endDate <= today()) {
        employee.status = 'ended'
        for (const held of employee.positions) {
          if (!held.endDate) held.endDate = input.endDate
          held.active = false
        }
        // The person loses the company unless they hold a company role there (ORG-03).
        const account = Object.values(api.accounts).find(
          (candidate) => candidate.user.id === employee.person.id,
        )
        const membership = account?.companies.find((company) => company.id === companyId)
        // The implicit employee role ends with the employment.
        if (account && membership?.roles.every((role) => role === 'employee')) {
          account.companies = account.companies.filter((company) => company.id !== companyId)
        }
      }
      return { json: employee satisfies Employee }
    }),
  )
  api.on('GET', '/api/v1/me/employment', (request) => {
    if (!api.me) return problemResponse(401, 'UNAUTHENTICATED')
    const companyId = request.request.headers()['x-company-id']
    if (!companyId) return problemResponse(403, 'TENANT_REQUIRED')
    if (!api.me.companies.some((company) => company.id === companyId)) {
      return problemResponse(403, 'TENANT_FORBIDDEN')
    }
    const mine = listOf(companyId).filter((employee) => employee.person.id === api.me?.user.id)
    const record = mine.find((employee) => employee.status === 'active') ?? mine.at(-1)
    return record ? { json: record satisfies Employee } : problemResponse(404, 'NOT_FOUND')
  })
}
