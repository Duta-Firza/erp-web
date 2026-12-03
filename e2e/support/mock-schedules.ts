import type {
  AssignScheduleRequest,
  AssignScheduleResult,
  CreateWorkScheduleRequest,
  EmployeeSchedule,
  EmployeeScheduleHistory,
  EmployeeScheduleInForce,
  EmployeeScheduleList,
  EndEmployeeScheduleRequest,
  ScheduleDay,
  ScheduleDayInput,
  ScheduleWeekInput,
  UpdateWorkScheduleRequest,
  WorkSchedule,
  WorkScheduleList,
} from '../../src/api/generated/model'
import { problem } from '../../src/test/fixtures'
import { week } from '../../src/test/fixtures/schedules'
import type { MockApi, MockResponse } from './api'
import { problemResponse } from './api'
import { fieldProblem } from './mock-work-locations'

/** Today in Jakarta, as the API's company date. */
function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
}

function dayBefore(date: string): string {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() - 1)
  return value.toISOString().slice(0, 10)
}

function dayOf(input: ScheduleDayInput): ScheduleDay {
  return {
    working: input.working,
    start: input.working ? (input.start ?? null) : null,
    end: input.working ? (input.end ?? null) : null,
    requiredMinutes: input.working ? (input.requiredMinutes ?? null) : null,
    latestStart: input.working ? (input.latestStart ?? null) : null,
  }
}

function weekOf(input: ScheduleWeekInput) {
  return week([input[1], input[2], input[3], input[4], input[5], input[6], input[7]].map(dayOf))
}

function newId(prefix: string): string {
  return `01938000-0000-7000-8000-${prefix}${String(Date.now()).slice(-10).padStart(10, '0')}`
}

/** `SCHEDULE_TIME_INVALID` per day, `SCHEDULE_NO_WORKING_DAY`, like the API. */
function validateWeek(type: WorkSchedule['type'], days: ScheduleWeekInput): MockResponse | null {
  const errors = (['1', '2', '3', '4', '5', '6', '7'] as const).flatMap((key) => {
    const day = days[key]
    if (!day.working) return []
    const ok =
      type === 'fixed'
        ? Boolean(day.start && day.end && day.end > day.start)
        : typeof day.requiredMinutes === 'number'
    return ok ? [] : [{ path: `days.${key}`, code: 'SCHEDULE_TIME_INVALID', message: 'invalid' }]
  })
  if (errors.length > 0) {
    return { status: 422, json: { ...problem(422, 'SCHEDULE_TIME_INVALID'), errors } }
  }
  if (!Object.values(days).some((day) => day.working)) {
    return fieldProblem('SCHEDULE_NO_WORKING_DAY', 'days')
  }
  return null
}

/**
 * Work schedules (ATT-02): schedules with archive, restore and make-default (which syncs the
 * company work week), assignments with the bulk outcome, and each employee's schedule.
 */
export function registerSchedules(api: MockApi): void {
  const schedulesOf = (companyId: string) => {
    const list = api.schedules.get(companyId) ?? []
    api.schedules.set(companyId, list)
    return list
  }
  const assignmentsOf = (companyId: string) => {
    const list = api.employeeSchedules.get(companyId) ?? []
    api.employeeSchedules.set(companyId, list)
    return list
  }
  const statusOf = (assignment: EmployeeSchedule) => {
    const now = today()
    if (assignment.effectiveFrom > now) return 'upcoming'
    if (assignment.effectiveTo !== null && assignment.effectiveTo < now) return 'ended'
    return 'current'
  }
  const countOf = (companyId: string, scheduleId: string) =>
    new Set(
      assignmentsOf(companyId)
        .filter(
          (assignment) => assignment.schedule.id === scheduleId && statusOf(assignment) !== 'ended',
        )
        .map((assignment) => assignment.employee.id),
    ).size
  const view = (companyId: string, schedule: WorkSchedule): WorkSchedule => ({
    ...schedule,
    assignedEmployeeCount: countOf(companyId, schedule.id),
  })
  /** The default's working days are the company work week (ORG-07). */
  const syncWorkWeek = (companyId: string, schedule: WorkSchedule) => {
    if (!schedule.isDefault) return
    const workWeek = ([1, 2, 3, 4, 5, 6, 7] as const).filter((day) => schedule.days[day].working)
    const current = api.companySettings.get(companyId) ?? {
      workWeek: [1, 2, 3, 4, 5],
      defaultLocale: api.groupSettings.defaultLocale,
    }
    api.companySettings.set(companyId, { ...current, workWeek })
  }
  const find = (companyId: string, id: string | undefined) =>
    schedulesOf(companyId).find((schedule) => schedule.id === id)
  const tenant = api.requireTenant.bind(api)

  api.on('GET', '/api/v1/work-schedules', (request) =>
    tenant(request, 'attendance.schedule.read', (companyId) => {
      const includeArchived = request.url.searchParams.get('includeArchived') === 'true'
      const data = schedulesOf(companyId)
        .filter((schedule) => includeArchived || !schedule.archivedAt)
        .map((schedule) => view(companyId, schedule))
        .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name))
      return { json: { data } satisfies WorkScheduleList }
    }),
  )
  api.on('GET', '/api/v1/work-schedules/:id', (request) =>
    tenant(request, 'attendance.schedule.read', (companyId) => {
      const schedule = find(companyId, request.params.id)
      return schedule
        ? { json: view(companyId, schedule) satisfies WorkSchedule }
        : problemResponse(404, 'NOT_FOUND')
    }),
  )
  api.on('POST', '/api/v1/work-schedules', (request) =>
    tenant(request, 'attendance.schedule.manage', (companyId) => {
      const input = request.body as CreateWorkScheduleRequest
      const code = input.code.toUpperCase()
      if (schedulesOf(companyId).some((schedule) => schedule.code === code)) {
        return fieldProblem('SCHEDULE_CODE_TAKEN', 'code')
      }
      const invalid = validateWeek(input.type, input.days)
      if (invalid) return invalid
      const now = new Date().toISOString()
      const created: WorkSchedule = {
        id: newId('5'),
        code,
        name: input.name,
        type: input.type,
        days: weekOf(input.days),
        breakMinutes: input.breakMinutes ?? 0,
        lateGraceMinutes: input.lateGraceMinutes ?? 0,
        earlyOutGraceMinutes: input.type === 'fixed' ? (input.earlyOutGraceMinutes ?? 0) : 0,
        isDefault: false,
        assignedEmployeeCount: 0,
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
      }
      schedulesOf(companyId).push(created)
      return { status: 201, json: created satisfies WorkSchedule }
    }),
  )
  api.on('PATCH', '/api/v1/work-schedules/:id', (request) =>
    tenant(request, 'attendance.schedule.manage', (companyId) => {
      const schedule = find(companyId, request.params.id)
      if (!schedule) return problemResponse(404, 'NOT_FOUND')
      const { days, code, ...changes } = request.body as UpdateWorkScheduleRequest
      if (
        code &&
        schedulesOf(companyId).some(
          (other) => other.code === code.toUpperCase() && other.id !== schedule.id,
        )
      ) {
        return fieldProblem('SCHEDULE_CODE_TAKEN', 'code')
      }
      if (days) {
        const invalid = validateWeek(changes.type ?? schedule.type, days)
        if (invalid) return invalid
      }
      Object.assign(schedule, changes, {
        ...(code && { code: code.toUpperCase() }),
        ...(days && { days: weekOf(days) }),
        updatedAt: new Date().toISOString(),
      })
      syncWorkWeek(companyId, schedule)
      return { json: view(companyId, schedule) satisfies WorkSchedule }
    }),
  )
  api.on('POST', '/api/v1/work-schedules/:id/archive', (request) =>
    tenant(request, 'attendance.schedule.manage', (companyId) => {
      const schedule = find(companyId, request.params.id)
      if (!schedule) return problemResponse(404, 'NOT_FOUND')
      if (schedule.archivedAt) return problemResponse(409, 'SCHEDULE_ALREADY_ARCHIVED')
      if (schedule.isDefault) return problemResponse(422, 'SCHEDULE_IS_DEFAULT')
      if (countOf(companyId, schedule.id) > 0) return problemResponse(422, 'SCHEDULE_IN_USE')
      schedule.archivedAt = new Date().toISOString()
      return { json: view(companyId, schedule) satisfies WorkSchedule }
    }),
  )
  api.on('POST', '/api/v1/work-schedules/:id/restore', (request) =>
    tenant(request, 'attendance.schedule.manage', (companyId) => {
      const schedule = find(companyId, request.params.id)
      if (!schedule) return problemResponse(404, 'NOT_FOUND')
      if (!schedule.archivedAt) return problemResponse(409, 'SCHEDULE_NOT_ARCHIVED')
      schedule.archivedAt = null
      return { json: view(companyId, schedule) satisfies WorkSchedule }
    }),
  )
  api.on('POST', '/api/v1/work-schedules/:id/make-default', (request) =>
    tenant(request, 'attendance.schedule.manage', (companyId) => {
      const schedule = find(companyId, request.params.id)
      if (!schedule) return problemResponse(404, 'NOT_FOUND')
      if (schedule.archivedAt) return problemResponse(422, 'SCHEDULE_ARCHIVED')
      for (const other of schedulesOf(companyId)) other.isDefault = other.id === schedule.id
      syncWorkWeek(companyId, schedule)
      return { json: view(companyId, schedule) satisfies WorkSchedule }
    }),
  )
  api.on('GET', '/api/v1/work-schedules/:id/assignments', (request) =>
    tenant(request, 'attendance.schedule.read', (companyId) => {
      if (!find(companyId, request.params.id)) return problemResponse(404, 'NOT_FOUND')
      const status = request.url.searchParams.get('status')
      const data = assignmentsOf(companyId)
        .filter(
          (assignment) =>
            assignment.schedule.id === request.params.id &&
            (!status || statusOf(assignment) === status),
        )
        .sort((a, b) => a.employee.fullName.localeCompare(b.employee.fullName))
      return { json: { data, nextCursor: null } satisfies EmployeeScheduleList }
    }),
  )
  api.on('POST', '/api/v1/work-schedules/:id/assignments', (request) =>
    tenant(request, 'attendance.schedule.manage', (companyId) => {
      const schedule = find(companyId, request.params.id)
      if (!schedule) return problemResponse(404, 'NOT_FOUND')
      if (schedule.archivedAt) return problemResponse(422, 'SCHEDULE_ARCHIVED')
      const { employeeIds, effectiveFrom } = request.body as AssignScheduleRequest
      const result: AssignScheduleResult = { assigned: [], failed: [] }
      const list = assignmentsOf(companyId)
      for (const employeeId of employeeIds) {
        const employee = (api.employees.get(companyId) ?? []).find(
          (candidate) => candidate.id === employeeId,
        )
        if (!employee) {
          result.failed.push({ employeeId, code: 'EMPLOYEE_NOT_FOUND' })
          continue
        }
        if (effectiveFrom < employee.joinDate) {
          result.failed.push({ employeeId, code: 'SCHEDULE_BEFORE_JOIN' })
          continue
        }
        if (employee.endDate !== null && employee.endDate < effectiveFrom) {
          result.failed.push({ employeeId, code: 'EMPLOYMENT_ENDED' })
          continue
        }
        // The assignment covering the date ends the day before; later ones are cancelled.
        for (let index = list.length - 1; index >= 0; index--) {
          const existing = list[index]
          if (!existing || existing.employee.id !== employeeId) continue
          if (existing.effectiveFrom >= effectiveFrom) list.splice(index, 1)
          else if (existing.effectiveTo === null || existing.effectiveTo >= effectiveFrom) {
            existing.effectiveTo = dayBefore(effectiveFrom)
          }
        }
        list.push({
          id: newId('6'),
          employee: {
            id: employee.id,
            employeeNo: employee.employeeNo,
            fullName: employee.person.fullName,
            status: employee.status,
          },
          schedule: {
            id: schedule.id,
            code: schedule.code,
            name: schedule.name,
            type: schedule.type,
            archived: false,
          },
          effectiveFrom,
          effectiveTo: null,
          createdAt: new Date().toISOString(),
        })
        result.assigned.push(employeeId)
      }
      return { json: result satisfies AssignScheduleResult }
    }),
  )
  api.on('POST', '/api/v1/employee-schedules/:id/end', (request) =>
    tenant(request, 'attendance.schedule.manage', (companyId) => {
      const assignment = assignmentsOf(companyId).find(
        (candidate) => candidate.id === request.params.id,
      )
      if (!assignment) return problemResponse(404, 'NOT_FOUND')
      const { effectiveTo } = request.body as EndEmployeeScheduleRequest
      if (effectiveTo < assignment.effectiveFrom) {
        return fieldProblem('SCHEDULE_END_INVALID', 'effectiveTo')
      }
      assignment.effectiveTo = effectiveTo
      return { json: assignment satisfies EmployeeSchedule }
    }),
  )
  api.on('GET', '/api/v1/employees/:id/schedule', (request) =>
    tenant(request, 'attendance.schedule.read', (companyId) => {
      const date = request.url.searchParams.get('date') ?? today()
      if (
        !(api.employees.get(companyId) ?? []).some((employee) => employee.id === request.params.id)
      ) {
        return problemResponse(404, 'NOT_FOUND')
      }
      const assignment = assignmentsOf(companyId).find(
        (candidate) =>
          candidate.employee.id === request.params.id &&
          candidate.effectiveFrom <= date &&
          (candidate.effectiveTo === null || candidate.effectiveTo >= date),
      )
      const schedule = assignment
        ? find(companyId, assignment.schedule.id)
        : schedulesOf(companyId).find((candidate) => candidate.isDefault)
      return {
        json: {
          date,
          source: assignment ? 'assignment' : 'default',
          schedule: schedule ? view(companyId, schedule) : null,
          assignment: assignment
            ? {
                id: assignment.id,
                effectiveFrom: assignment.effectiveFrom,
                effectiveTo: assignment.effectiveTo,
              }
            : null,
        } satisfies EmployeeScheduleInForce,
      }
    }),
  )
  api.on('GET', '/api/v1/employees/:id/schedules', (request) =>
    tenant(request, 'attendance.schedule.read', (companyId) => ({
      json: {
        data: assignmentsOf(companyId)
          .filter((assignment) => assignment.employee.id === request.params.id)
          .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom)),
      } satisfies EmployeeScheduleHistory,
    })),
  )
}
