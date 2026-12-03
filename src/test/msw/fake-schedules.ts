import { HttpResponse, http } from 'msw'
import type {
  AssignScheduleRequest,
  AssignScheduleResult,
  CreateWorkScheduleRequest,
  EmployeeList,
  EmployeeSchedule,
  EmployeeScheduleHistory,
  EmployeeScheduleInForce,
  EmployeeScheduleList,
  ScheduleDay,
  ScheduleDayInput,
  ScheduleWeekInput,
  UpdateWorkScheduleRequest,
  WorkSchedule,
  WorkScheduleList,
} from '@/api/generated/model'
import { ids, problem } from '@/test/fixtures'
import { employeeFixtures, employeeSummary } from '@/test/fixtures/employees'
import { employeeScheduleFixtures, scheduleFixtures, week } from '@/test/fixtures/schedules'
import { server } from './server'

/** "Today" for these fakes, fixed so the tests do not depend on the date. */
export const FAKE_TODAY = '2026-12-03'

function problemJson(status: number, code: string, extra: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { ...problem(status, code), ...extra },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

function dayOf(input: ScheduleDayInput): ScheduleDay {
  return {
    working: input.working,
    start: input.start ?? null,
    end: input.end ?? null,
    requiredMinutes: input.requiredMinutes ?? null,
    latestStart: input.latestStart ?? null,
  }
}

function weekOf(input: ScheduleWeekInput) {
  return week([input[1], input[2], input[3], input[4], input[5], input[6], input[7]].map(dayOf))
}

/**
 * A small in-memory version of the ATT-02 endpoints for DF in component tests, with the active
 * employees for the picker. Returns the state so tests can assert on the requests.
 */
export function fakeSchedulesApi() {
  const state = {
    schedules: scheduleFixtures().get(ids.df) ?? [],
    assignments: employeeScheduleFixtures().get(ids.df) ?? [],
    creates: [] as CreateWorkScheduleRequest[],
    updates: [] as UpdateWorkScheduleRequest[],
    assigns: [] as AssignScheduleRequest[],
  }
  const employees = (employeeFixtures().get(ids.df) ?? []).filter(
    (employee) => employee.status === 'active',
  )
  const find = (id: unknown) => state.schedules.find((schedule) => schedule.id === id)
  const statusOf = (assignment: EmployeeSchedule) =>
    assignment.effectiveFrom > FAKE_TODAY
      ? 'upcoming'
      : assignment.effectiveTo !== null && assignment.effectiveTo < FAKE_TODAY
        ? 'ended'
        : 'current'

  server.use(
    http.get('/api/v1/employees', () =>
      HttpResponse.json<EmployeeList>({ data: employees.map(employeeSummary), nextCursor: null }),
    ),
    http.get('/api/v1/work-schedules', () =>
      HttpResponse.json<WorkScheduleList>({
        data: state.schedules.filter((schedule) => !schedule.archivedAt),
      }),
    ),
    http.get('/api/v1/work-schedules/:id', ({ params }) => {
      const schedule = find(params.id)
      return schedule ? HttpResponse.json<WorkSchedule>(schedule) : problemJson(404, 'NOT_FOUND')
    }),
    http.post('/api/v1/work-schedules', async ({ request }) => {
      const body = (await request.json()) as CreateWorkScheduleRequest
      state.creates.push(body)
      if (state.schedules.some((schedule) => schedule.code === body.code)) {
        return problemJson(422, 'SCHEDULE_CODE_TAKEN', {
          errors: [{ path: 'code', code: 'SCHEDULE_CODE_TAKEN', message: 'taken' }],
        })
      }
      const created: WorkSchedule = {
        id: '01938000-0000-7000-8000-0000000050ff',
        code: body.code,
        name: body.name,
        type: body.type,
        days: weekOf(body.days),
        breakMinutes: body.breakMinutes ?? 0,
        lateGraceMinutes: body.lateGraceMinutes ?? 0,
        earlyOutGraceMinutes: body.earlyOutGraceMinutes ?? 0,
        isDefault: false,
        assignedEmployeeCount: 0,
        archivedAt: null,
        createdAt: '2026-12-03T02:00:00Z',
        updatedAt: '2026-12-03T02:00:00Z',
      }
      state.schedules.push(created)
      return HttpResponse.json<WorkSchedule>(created, { status: 201 })
    }),
    http.patch('/api/v1/work-schedules/:id', async ({ params, request }) => {
      const schedule = find(params.id)
      if (!schedule) return problemJson(404, 'NOT_FOUND')
      const { days, ...changes } = (await request.json()) as UpdateWorkScheduleRequest
      state.updates.push({ days, ...changes })
      Object.assign(schedule, changes, days ? { days: weekOf(days) } : {})
      return HttpResponse.json<WorkSchedule>(schedule)
    }),
    http.post('/api/v1/work-schedules/:id/archive', ({ params }) => {
      const schedule = find(params.id)
      if (!schedule) return problemJson(404, 'NOT_FOUND')
      if (schedule.isDefault) return problemJson(422, 'SCHEDULE_IS_DEFAULT')
      if (schedule.assignedEmployeeCount > 0) return problemJson(422, 'SCHEDULE_IN_USE')
      schedule.archivedAt = '2026-12-03T03:00:00Z'
      return HttpResponse.json<WorkSchedule>(schedule)
    }),
    http.post('/api/v1/work-schedules/:id/make-default', ({ params }) => {
      const schedule = find(params.id)
      if (!schedule) return problemJson(404, 'NOT_FOUND')
      for (const other of state.schedules) other.isDefault = other.id === schedule.id
      return HttpResponse.json<WorkSchedule>(schedule)
    }),
    http.get('/api/v1/work-schedules/:id/assignments', ({ params, request }) => {
      const status = new URL(request.url).searchParams.get('status')
      const data = state.assignments.filter(
        (assignment) =>
          assignment.schedule.id === params.id && (!status || statusOf(assignment) === status),
      )
      return HttpResponse.json<EmployeeScheduleList>({ data, nextCursor: null })
    }),
    http.post('/api/v1/work-schedules/:id/assignments', async ({ params, request }) => {
      const schedule = find(params.id)
      if (!schedule) return problemJson(404, 'NOT_FOUND')
      const body = (await request.json()) as AssignScheduleRequest
      state.assigns.push(body)
      const result: AssignScheduleResult = { assigned: [], failed: [] }
      for (const employeeId of body.employeeIds) {
        const employee = employees.find((candidate) => candidate.id === employeeId)
        if (!employee) result.failed.push({ employeeId, code: 'EMPLOYEE_NOT_FOUND' })
        else if (body.effectiveFrom < employee.joinDate) {
          result.failed.push({ employeeId, code: 'SCHEDULE_BEFORE_JOIN' })
        } else {
          result.assigned.push(employeeId)
          state.assignments.push({
            id: `01938000-0000-7000-8000-0000000052${String(state.assignments.length).padStart(2, '0')}`,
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
            effectiveFrom: body.effectiveFrom,
            effectiveTo: null,
            createdAt: '2026-12-03T03:00:00Z',
          })
        }
      }
      return HttpResponse.json<AssignScheduleResult>(result)
    }),
    http.get('/api/v1/employees/:id/schedule', ({ params }) => {
      const assignment = state.assignments.find(
        (candidate) => candidate.employee.id === params.id && statusOf(candidate) === 'current',
      )
      const schedule = assignment
        ? find(assignment.schedule.id)
        : state.schedules.find((candidate) => candidate.isDefault)
      return HttpResponse.json<EmployeeScheduleInForce>({
        date: FAKE_TODAY,
        source: assignment ? 'assignment' : 'default',
        schedule: schedule ?? null,
        assignment: assignment
          ? {
              id: assignment.id,
              effectiveFrom: assignment.effectiveFrom,
              effectiveTo: assignment.effectiveTo,
            }
          : null,
      })
    }),
    http.get('/api/v1/employees/:id/schedules', ({ params }) =>
      HttpResponse.json<EmployeeScheduleHistory>({
        data: state.assignments
          .filter((assignment) => assignment.employee.id === params.id)
          .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom)),
      }),
    ),
  )
  return state
}
