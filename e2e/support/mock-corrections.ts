import type {
  ApplyAttendanceCorrection,
  ApprovalDetail,
  AttendanceCorrection,
  AttendanceCorrectionChange,
  AttendanceCorrectionDetail,
  AttendanceCorrectionList,
  AttendanceCorrectionPreview,
  AttendanceCorrectionPreviewInput,
  AttendanceCorrectionStatus,
  AttendanceDayDetail,
  Employee,
  HrAttendanceCorrectionPreviewInput,
  RequestAttachmentUrl,
  SubmitAttendanceCorrection,
} from '../../src/api/generated/model'
import { ids, problem } from '../../src/test/fixtures'
import { dewiLeaveApproval } from '../../src/test/fixtures/approvals'
import {
  changeSummaryOf,
  changeViewsOf,
  correctionPreviewOf,
} from '../../src/test/fixtures/attendance-corrections'
import {
  type DayCorrection,
  type DayCorrections,
  employeeDayDetail,
} from '../../src/test/fixtures/attendance-days'
import { employeeIds, personIds } from '../../src/test/fixtures/employees'
import type { MockApi, MockRequest } from './api'
import { problemResponse } from './api'
import { signedInEmployee } from './mock-clock'
import { jakartaToday } from './mock-days'

/** A correction the mock stores (ATT-12); its status follows its approval instance. */
export interface MockCorrection {
  id: string
  companyId: string
  employeeId: string
  employeeNo: string
  fullName: string
  /** The requester's user (the HR user for an HR correction). */
  userId: string
  date: string
  changes: AttendanceCorrectionChange[]
  reason: string
  attachmentFileId: string | null
  origin: 'self' | 'hr'
  approvalId: string | null
  /** For an HR correction: who applied it. */
  appliedBy: { userId: string; fullName: string } | null
  idempotencyKey: string
  createdAt: string
  /** The day as it was when the correction was sent (the "before" side). */
  before: AttendanceCorrectionPreview['before']
  after: AttendanceCorrectionPreview['after']
}

/**
 * Attendance corrections (ATT-12): the preview from the day fixtures, "Kirim koreksi" (which opens
 * an approval instance for Siti, Dewi's manager), the detail and withdrawal, the lists, and HR's
 * direct correction. Approved corrections change the days the other mocks return.
 */
export function registerCorrections(api: MockApi): void {
  const approvalOf = (correction: MockCorrection) =>
    api.approvals.find((item) => item.detail.id === correction.approvalId)
  const statusOf = (correction: MockCorrection): AttendanceCorrectionStatus => {
    if (correction.origin === 'hr') return 'approved'
    return approvalOf(correction)?.detail.status ?? 'pending'
  }
  const approverOf = (correction: MockCorrection) => {
    if (correction.origin === 'hr') return correction.appliedBy
    const decision = [...(approvalOf(correction)?.detail.history ?? [])]
      .reverse()
      .find((entry) => entry.action === 'approve' || entry.action === 'reject')
    return decision?.actor.userId && decision.actor.fullName
      ? { userId: decision.actor.userId, fullName: decision.actor.fullName }
      : null
  }
  api.correctionDays = (): DayCorrections => {
    const days = new Map<string, DayCorrection>()
    for (const correction of api.corrections) {
      days.set(`${correction.employeeId}:${correction.date}`, {
        id: correction.id,
        status: statusOf(correction),
        changes: correction.changes,
        approvedBy: approverOf(correction),
      })
    }
    return days
  }

  const itemOf = (correction: MockCorrection): AttendanceCorrection => {
    const approval = approvalOf(correction)?.detail
    const status = statusOf(correction)
    const decided = status !== 'pending'
    const events = employeeDayDetail(correction.employeeId, correction.date, jakartaToday()).events
    return {
      id: correction.id,
      employee: {
        id: correction.employeeId,
        employeeNo: correction.employeeNo,
        fullName: correction.fullName,
      },
      date: correction.date,
      timezone: 'Asia/Jakarta',
      changes: changeViewsOf(correction.changes, events),
      changeSummary: changeSummaryOf(correction.changes, events),
      reason: correction.reason,
      attachment: correction.attachmentFileId
        ? { fileName: 'bukti-rapat.pdf', mimeType: 'application/pdf' }
        : null,
      status,
      origin: correction.origin,
      approval: approval
        ? {
            id: approval.id,
            requestType: 'attendance_correction',
            requestId: correction.id,
            status: approval.status,
            currentStep: approval.currentStep,
            totalSteps: approval.totalSteps,
            needsAssignment: false,
            pendingApprovers:
              approval.status === 'pending'
                ? approval.steps
                    .filter((step) => step.step === approval.currentStep)
                    .flatMap((step) =>
                      step.assignees
                        .filter((assignee) => assignee.status === 'pending')
                        .map((assignee) => ({
                          userId: assignee.userId,
                          fullName: assignee.fullName,
                        })),
                    )
                : [],
          }
        : null,
      createdAt: correction.createdAt,
      decidedAt: decided ? (approval?.decidedAt ?? correction.createdAt) : null,
      decidedBy: decided ? approverOf(correction) : null,
      decisionNote:
        correction.origin === 'hr'
          ? correction.reason
          : ([...(approval?.history ?? [])].reverse().find((entry) => entry.action === 'reject')
              ?.reason ?? null),
      appliedAt: status === 'approved' ? (approval?.decidedAt ?? correction.createdAt) : null,
      cancelledAt: status === 'cancelled' ? new Date().toISOString() : null,
    }
  }
  const detailOf = (correction: MockCorrection): AttendanceCorrectionDetail => ({
    ...itemOf(correction),
    before: correction.before,
    after: correction.after,
    can: {
      withdraw: statusOf(correction) === 'pending' && correction.userId === api.me?.user.id,
    },
  })
  /** The requester, the approvers and holders of attendance.record.read. */
  const visible = (request: MockRequest, correction: MockCorrection) => {
    const me = api.me
    if (!me) return false
    const membership = me.companies.find((company) => company.id === correction.companyId)
    if (membership?.permissions.includes('attendance.record.read')) return true
    if (correction.userId === me.user.id) return true
    const approval = approvalOf(correction)?.detail
    return (
      Boolean(
        approval?.steps.some((step) =>
          step.assignees.some((assignee) => assignee.userId === me.user.id),
        ),
      ) && request.request.headers()['x-company-id'] === correction.companyId
    )
  }
  const dayOf = (employeeId: string, date: string) =>
    employeeDayDetail(
      employeeId,
      date,
      jakartaToday(),
      api.hrClockOuts,
      api.attendanceLeave,
      api.correctionDays(),
    )

  /** "Kirim koreksi": the correction and its approval instance, waiting for Siti. */
  const create = ({
    id: givenId,
    companyId,
    employee,
    userId,
    body,
    key,
    preview,
    events,
  }: {
    id?: string
    companyId: string
    employee: Employee
    userId: string
    body: SubmitAttendanceCorrection
    key: string
    preview: AttendanceCorrectionPreview
    events: AttendanceDayDetail['events']
  }): MockCorrection => {
    const stamp = `${Date.now()}${api.corrections.length}`.slice(-11)
    const id = givenId ?? `01938000-0000-7000-8000-c${stamp}`
    const approvalId = `01938000-0000-7000-8000-a${stamp}`
    const approval: ApprovalDetail = {
      ...dewiLeaveApproval(),
      id: approvalId,
      requestType: 'attendance_correction',
      requestId: id,
      totalSteps: 1,
      submittedAt: new Date().toISOString(),
      stepStartedAt: new Date().toISOString(),
      card: {
        title: 'Koreksi absensi',
        subtitle: changeSummaryOf(body.changes, events),
        period: { from: body.date, to: body.date },
        link: `attendance/corrections/${id}`,
        facts: [{ label: 'Alasan', value: body.reason }],
        requestStatus: null,
      },
      steps: [dewiLeaveApproval().steps[0] as ApprovalDetail['steps'][number]],
    }
    api.approvals.push({ companyId, detail: approval })
    const correction: MockCorrection = {
      id,
      companyId,
      employeeId: employee.id,
      employeeNo: employee.employeeNo,
      fullName: employee.person.fullName,
      userId,
      date: body.date,
      changes: body.changes,
      reason: body.reason,
      attachmentFileId: body.attachmentFileId ?? null,
      origin: 'self',
      approvalId,
      appliedBy: null,
      idempotencyKey: key,
      createdAt: new Date().toISOString(),
      before: preview.before,
      after: preview.after,
    }
    api.corrections.push(correction)
    return correction
  }
  api.seedCorrection = (companyId, employee, userId, body, id) => {
    const day = dayOf(employee.id, body.date)
    return create({
      id,
      companyId,
      employee,
      userId,
      body,
      key: `seed-${api.corrections.length}`,
      preview: correctionPreviewOf(day, body.changes, jakartaToday()),
      events: day.events,
    })
  }

  api.on('POST', '/api/v1/attendance/corrections/preview', (request) => {
    const found = signedInEmployee(api, request)
    if (!('employee' in found)) return found
    const body = request.body as AttendanceCorrectionPreviewInput
    return {
      json: correctionPreviewOf(
        dayOf(found.employee.id, body.date),
        body.changes,
        jakartaToday(),
      ) satisfies AttendanceCorrectionPreview,
    }
  })

  api.on('POST', '/api/v1/attendance/corrections', (request) => {
    const found = signedInEmployee(api, request)
    if (!('employee' in found)) return found
    const me = api.me
    if (!me) return problemResponse(401, 'UNAUTHENTICATED')
    const key = request.request.headers()['idempotency-key']
    if (!key) return problemResponse(422, 'IDEMPOTENCY_KEY_REQUIRED')
    const replay = api.corrections.find((item) => item.idempotencyKey === key)
    if (replay) return { json: detailOf(replay) }
    const body = request.body as SubmitAttendanceCorrection
    const day = dayOf(found.employee.id, body.date)
    if (day.correction?.status === 'pending') {
      return {
        status: 409,
        json: { ...problem(409, 'CORRECTION_PENDING_EXISTS'), correctionId: day.correction.id },
      }
    }
    const preview = correctionPreviewOf(day, body.changes, jakartaToday())
    const broken = preview.errors[0]
    if (broken) {
      return {
        status: broken.code === 'CORRECTION_PENDING_EXISTS' ? 409 : 422,
        json: {
          ...problem(422, broken.code),
          ...(broken.code === 'CORRECTION_SEQUENCE_INVALID'
            ? {
                errors: preview.errors.filter(
                  (error) => error.code === 'CORRECTION_SEQUENCE_INVALID',
                ),
              }
            : broken),
        },
      }
    }
    const correction = create({
      companyId: found.companyId,
      employee: found.employee,
      userId: me.user.id,
      body,
      key,
      preview,
      events: day.events,
    })
    return { status: 201, json: detailOf(correction) }
  })

  api.on('GET', '/api/v1/attendance/corrections/:id', (request) => {
    const correction = api.corrections.find((item) => item.id === request.params.id)
    if (!correction || !visible(request, correction)) return problemResponse(404, 'NOT_FOUND')
    return { json: detailOf(correction) }
  })

  api.on('GET', '/api/v1/attendance/corrections/:id/attachment', (request) => {
    const correction = api.corrections.find((item) => item.id === request.params.id)
    if (!correction?.attachmentFileId || !visible(request, correction)) {
      return problemResponse(404, 'NOT_FOUND')
    }
    return {
      json: {
        url: 'http://localhost:9000/erp-files/bukti-rapat.pdf',
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        fileName: 'bukti-rapat.pdf',
        mimeType: 'application/pdf',
      } satisfies RequestAttachmentUrl,
    }
  })

  api.on('POST', '/api/v1/attendance/corrections/:id/withdraw', (request) => {
    const correction = api.corrections.find((item) => item.id === request.params.id)
    if (!correction || !visible(request, correction)) return problemResponse(404, 'NOT_FOUND')
    if (correction.userId !== api.me?.user.id) return problemResponse(403, 'FORBIDDEN')
    const approval = approvalOf(correction)
    if (approval?.detail.status !== 'pending') {
      return problemResponse(409, 'CORRECTION_NOT_PENDING')
    }
    approval.detail.status = 'cancelled'
    approval.detail.currentStep = null
    return { json: detailOf(correction) }
  })

  const listOf = (rows: MockCorrection[], params: URLSearchParams) => {
    const status = params.get('status')
    const q = params.get('q')?.toLowerCase()
    const data = rows
      .filter((row) => !status || statusOf(row) === status)
      .filter(
        (row) =>
          !q || row.fullName.toLowerCase().includes(q) || row.employeeNo.toLowerCase().includes(q),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(itemOf)
    return { json: { data, nextCursor: null } satisfies AttendanceCorrectionList }
  }
  api.on('GET', '/api/v1/me/attendance/corrections', (request) => {
    const found = signedInEmployee(api, request)
    if (!('employee' in found)) return found
    return listOf(
      api.corrections.filter((row) => row.employeeId === found.employee.id),
      request.url.searchParams,
    )
  })
  api.on('GET', '/api/v1/attendance/corrections', (request) =>
    api.requireTenant(request, 'attendance.record.read', (companyId) =>
      listOf(
        api.corrections.filter((row) => row.companyId === companyId),
        request.url.searchParams,
      ),
    ),
  )

  api.on('POST', '/api/v1/attendance/employees/:id/days/:date/corrections/preview', (request) =>
    api.requireTenant(request, 'attendance.event.manage', (companyId) => {
      const employee = (api.employees.get(companyId) ?? []).find(
        (candidate) => candidate.id === request.params.id,
      )
      if (!employee) return problemResponse(404, 'NOT_FOUND')
      const body = request.body as HrAttendanceCorrectionPreviewInput
      return {
        json: correctionPreviewOf(
          dayOf(employee.id, request.params.date ?? ''),
          body.changes,
          jakartaToday(),
        ) satisfies AttendanceCorrectionPreview,
      }
    }),
  )

  api.on('POST', '/api/v1/attendance/employees/:id/days/:date/corrections', (request) =>
    api.requireTenant(request, 'attendance.event.manage', (companyId) => {
      const me = api.me
      if (!me) return problemResponse(401, 'UNAUTHENTICATED')
      const employee = (api.employees.get(companyId) ?? []).find(
        (candidate) => candidate.id === request.params.id,
      )
      if (!employee) return problemResponse(404, 'NOT_FOUND')
      const key = request.request.headers()['idempotency-key']
      if (!key) return problemResponse(422, 'IDEMPOTENCY_KEY_REQUIRED')
      const replay = api.corrections.find((item) => item.idempotencyKey === key)
      if (replay) return { json: detailOf(replay) }
      const body = request.body as ApplyAttendanceCorrection
      const date = request.params.date ?? ''
      const day = dayOf(employee.id, date)
      const preview = correctionPreviewOf(day, body.changes, jakartaToday())
      const broken = preview.errors[0]
      if (broken) return { status: 422, json: { ...problem(422, broken.code), ...broken } }
      const correction: MockCorrection = {
        id: `01938000-0000-7000-8000-d${String(Date.now()).slice(-11)}`,
        companyId,
        employeeId: employee.id,
        employeeNo: employee.employeeNo,
        fullName: employee.person.fullName,
        userId: me.user.id,
        date,
        changes: body.changes,
        reason: body.hrNote,
        attachmentFileId: null,
        origin: 'hr',
        approvalId: null,
        appliedBy: { userId: me.user.id, fullName: me.user.fullName },
        idempotencyKey: key,
        createdAt: new Date().toISOString(),
        before: preview.before,
        after: preview.after,
      }
      api.corrections.push(correction)
      return { status: 201, json: detailOf(correction) }
    }),
  )
}

/**
 * The latest past weekday of the last week that has clock events in the day fixtures (not the
 * absent 4th or the 25th's holiday): a day an employee may still correct.
 */
export function recentWorkday(today = jakartaToday()): string {
  for (let back = 1; back <= 7; back += 1) {
    const date = new Date(`${today}T00:00:00Z`)
    date.setUTCDate(date.getUTCDate() - back)
    const weekday = date.getUTCDay()
    const day = date.toISOString().slice(8, 10)
    if (weekday === 0 || weekday === 6 || day === '04' || day === '25') continue
    return date.toISOString().slice(0, 10)
  }
  throw new Error('No workday in the last week')
}

export const DEWI_CORRECTION_ID = '01938000-0000-7000-8000-00000000c001'

/**
 * Dewi asked to move the clock-in of her latest workday to 07:30; it waits for Siti. Returns the
 * correction.
 */
export function seedDewiCorrection(api: MockApi): MockCorrection {
  const dewi = (api.employees.get(ids.df) ?? []).find(
    (employee) => employee.id === employeeIds.dewi,
  )
  if (!dewi) throw new Error('Dewi is missing from the mock employees')
  const date = recentWorkday()
  const clockIn = employeeDayDetail(dewi.id, date, jakartaToday()).events.find(
    (event) => event.kind === 'in',
  )
  if (!clockIn) throw new Error(`No clock-in on ${date}`)
  return api.seedCorrection(
    ids.df,
    dewi,
    personIds.dewi,
    {
      date,
      changes: [
        { action: 'void', eventId: clockIn.id },
        { action: 'add', kind: 'in', time: '07:30', nextDay: false },
      ],
      reason: 'Jam masuk tercatat salah karena sinyal lemah di lobi.',
    },
    DEWI_CORRECTION_ID,
  )
}
