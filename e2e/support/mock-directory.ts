import type {
  DepartmentPathItem,
  DirectoryCard,
  DirectoryList,
  DirectoryProfile,
  Employee,
  TeamList,
  TeamMember,
} from '../../src/api/generated/model'
import { type MockApi, problemResponse } from './api'

/** The employee's active primary position. */
function primaryOf(employee: Employee) {
  return employee.positions.find((held) => held.active && held.isPrimary)?.position ?? null
}

function cardOf(employee: Employee): DirectoryCard {
  return {
    employeeId: employee.id,
    fullName: employee.person.fullName,
    avatarUrl: employee.person.avatarUrl,
    primaryPosition: primaryOf(employee),
    department: employee.department,
  }
}

/**
 * The employee directory and my team (PPL-03), following the API's rules: active employees only,
 * search on name, primary position and department, the employment fields only for the person, a
 * manager above them or a holder of `people.employee.read`, the phone only when the person shows
 * it, and ended employees only for `people.employee.read`.
 */
export function registerDirectory(api: MockApi): void {
  const listOf = (companyId: string) => api.employees.get(companyId) ?? []
  const byName = (a: Employee, b: Employee) =>
    a.person.fullName.localeCompare(b.person.fullName) || a.id.localeCompare(b.id)
  /** Whether `viewerId` (an employee) is a manager above `employee`, up to 10 levels. */
  const managesAbove = (companyId: string, employee: Employee, viewerId: string | undefined) => {
    let current: Employee | undefined = employee
    for (let level = 0; level < 10 && current?.managerEmployeeId; level += 1) {
      if (current.managerEmployeeId === viewerId) return true
      const managerId: string = current.managerEmployeeId
      current = listOf(companyId).find((candidate) => candidate.id === managerId)
    }
    return false
  }
  const viewerOf = (companyId: string) =>
    listOf(companyId).find(
      (employee) => employee.person.id === api.me?.user.id && employee.status === 'active',
    )

  api.on('GET', '/api/v1/directory', (request) =>
    api.requireTenant(request, 'people.directory.read', (companyId) => {
      const get = (name: string) => request.url.searchParams.get(name)
      const query = (get('query') ?? '').toLowerCase()
      const data = listOf(companyId)
        .filter(
          (employee) =>
            employee.status === 'active' &&
            (!query ||
              [employee.person.fullName, primaryOf(employee)?.title, employee.department?.name]
                .filter((value): value is string => Boolean(value))
                .some((value) => value.toLowerCase().includes(query))) &&
            (!get('departmentId') || employee.departmentId === get('departmentId')) &&
            (!get('workLocationId') || employee.workLocationId === get('workLocationId')),
        )
        .sort(byName)
        .map(cardOf)
      return { json: { data, nextCursor: null } satisfies DirectoryList }
    }),
  )

  api.on('GET', '/api/v1/directory/:employeeId', (request) =>
    api.requireTenant(request, 'people.directory.read', (companyId) => {
      const employee = listOf(companyId).find(
        (candidate) => candidate.id === request.params.employeeId,
      )
      const company = api.me?.companies.find((candidate) => candidate.id === companyId)
      const canReadEmployees = company?.permissions.includes('people.employee.read') ?? false
      if (!employee || (employee.status === 'ended' && !canReadEmployees)) {
        return problemResponse(404, 'NOT_FOUND')
      }
      const viewer = viewerOf(companyId)
      const showEmployment =
        canReadEmployees ||
        employee.person.id === api.me?.user.id ||
        managesAbove(companyId, employee, viewer?.id)
      const departments = api.departments.get(companyId) ?? []
      const departmentPath: DepartmentPathItem[] = []
      let departmentId = employee.departmentId
      while (departmentId && departmentPath.length < 20) {
        const department = departments.find((candidate) => candidate.id === departmentId)
        if (!department) break
        departmentPath.unshift({ id: department.id, name: department.name })
        departmentId = department.parentId
      }
      const account = api.accounts[employee.person.email]
      const manager = listOf(companyId).find(
        (candidate) => candidate.id === employee.managerEmployeeId,
      )
      const positions = employee.positions
        .filter((held) => held.active)
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
        .map((held) => ({ position: held.position, isPrimary: held.isPrimary }))
      const profile: DirectoryProfile = {
        ...cardOf(employee),
        email: employee.person.email,
        status: employee.status,
        positions,
        departmentPath,
        workLocation: employee.workLocation,
        manager: manager ? cardOf(manager) : null,
        directReports: listOf(companyId)
          .filter(
            (candidate) =>
              candidate.managerEmployeeId === employee.id && candidate.status === 'active',
          )
          .sort(byName)
          .map(cardOf),
        employment: showEmployment
          ? {
              employeeNo: employee.employeeNo,
              employmentType: employee.employmentType,
              workArrangement: employee.workArrangement,
              joinDate: employee.joinDate,
              contractEndDate: employee.contractEndDate,
            }
          : null,
        ...(account?.user.showPhoneInDirectory && account.user.phone
          ? { phone: account.user.phone }
          : {}),
      }
      return { json: profile }
    }),
  )

  api.on('GET', '/api/v1/me/team', (request) =>
    api.requireTenant(request, 'people.directory.read', (companyId) => {
      const all = request.url.searchParams.get('include') === 'all'
      const viewer = viewerOf(companyId)
      const members: TeamMember[] = []
      const visit = (managerId: string, depth: number) => {
        if (depth > 10) return
        for (const report of listOf(companyId)) {
          if (report.managerEmployeeId !== managerId || report.status !== 'active') continue
          members.push({
            ...cardOf(report),
            isDirect: depth === 1,
            employmentType: report.employmentType,
            contractEndDate: report.contractEndDate,
          })
          if (all) visit(report.id, depth + 1)
        }
      }
      if (viewer) visit(viewer.id, 1)
      members.sort((a, b) => a.fullName.localeCompare(b.fullName))
      return { json: { data: members } satisfies TeamList }
    }),
  )
}
