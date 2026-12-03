import type {
  ApprovalDetail,
  LeaveCancellation,
  LeavePreview,
  LeavePreviewInput,
  LeaveRequestDetail,
  LeaveType,
  MyLeaveTypeList,
  RequestAttachmentUrl,
  RequestLeaveCancellation,
  SubmitLeaveRequest,
} from '../../src/api/generated/model'
import { ids, problem } from '../../src/test/fixtures'
import { dewiLeaveApproval } from '../../src/test/fixtures/approvals'
import { type MockApi, type MockRequest, type MockResponse, problemResponse } from './api'
import { defaultLeaveState } from './mock-leave'

/** A leave request of the mock (LEV-04, LEV-05), with the company and the requester's user. */
export interface MockLeaveRequest {
  companyId: string
  userId: string
  detail: LeaveRequestDetail
}

/** The holidays the mock's counting knows (a working-day leave skips them). */
const HOLIDAYS: Record<string, string> = { '2026-12-25': 'Natal' }
/** What is left of each tracked type, by type code, before a request. */
const AVAILABLE: Record<string, number> = { ANNUAL: 7 }

function datesBetween(start: string, end: string): string[] {
  const dates: string[] = []
  for (
    let date = new Date(`${start}T00:00:00Z`);
    date <= new Date(`${end}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + 1)
  ) {
    dates.push(date.toISOString().slice(0, 10))
  }
  return dates
}

/** The counting of LEV-04, small: weekends are days off and the holidays above are skipped. */
export function previewOf(type: LeaveType, input: LeavePreviewInput): LeavePreview {
  const days = datesBetween(input.startDate, input.endDate).map((date) => {
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
    const working = type.policy.counting === 'calendar_days' || (weekday !== 0 && weekday !== 6)
    const holiday = type.policy.counting === 'working_days' ? HOLIDAYS[date] : undefined
    const counted = working && !holiday
    return {
      date,
      counted,
      amount: counted ? (input.halfDayPart ? 0.5 : 1) : 0,
      reason: counted
        ? ('counted' as const)
        : holiday
          ? ('holiday' as const)
          : ('day_off' as const),
      holidayName: holiday ?? null,
      periodStart: `${date.slice(0, 4)}-01-01`,
      attendanceRecorded: false,
    }
  })
  const daysCount = days.reduce((sum, day) => sum + day.amount, 0)
  const available = AVAILABLE[type.code]
  const errors: LeavePreview['errors'] = []
  if (daysCount === 0) errors.push({ code: 'LEAVE_NO_WORKING_DAYS' })
  if (available !== undefined && daysCount > available) {
    errors.push({
      code: 'LEAVE_BALANCE_INSUFFICIENT',
      periodStart: `${input.startDate.slice(0, 4)}-01-01`,
      available,
      requested: daysCount,
    })
  }
  const threshold = type.policy.attachmentRequiredFromDays
  return {
    days,
    daysCount,
    periods:
      available === undefined
        ? []
        : [
            {
              periodStart: `${input.startDate.slice(0, 4)}-01-01`,
              periodEnd: `${input.startDate.slice(0, 4)}-12-31`,
              available,
              requested: daysCount,
              after: available - daysCount,
              projected: false,
            },
          ],
    attachment: {
      allowed: type.policy.attachmentMode !== 'none',
      required:
        type.policy.attachmentMode === 'required' || (threshold !== null && daysCount >= threshold),
    },
    warnings: [],
    errors,
  }
}

/** Dewi's approved annual leave on 14–15 Dec 2026, which she may ask to cancel. */
export function dewiApprovedLeave(): LeaveRequestDetail {
  return {
    id: '01938000-0000-7000-8000-00000000b201',
    employee: { id: '01938000-0000-7000-8000-0000000040a3', fullName: 'Dewi Lestari' },
    leaveType: {
      id: '01938000-0000-7000-8000-00000000d001',
      code: 'ANNUAL',
      name: 'Cuti tahunan',
      color: 'blue',
      category: 'annual',
    },
    startDate: '2026-12-14',
    endDate: '2026-12-15',
    halfDayPart: null,
    daysCount: 2,
    reason: 'Mengurus rumah.',
    status: 'approved',
    origin: 'self',
    attachment: null,
    handover: null,
    approval: {
      id: '01938000-0000-7000-8000-00000000a201',
      status: 'approved',
      currentStep: null,
      totalSteps: 1,
      pendingApprovers: [],
      needsAssignment: false,
    },
    decidedAt: '2026-12-02T03:00:00Z',
    decisionNote: null,
    cancelledAt: null,
    cancelKind: null,
    cancelReason: null,
    cancellation: null,
    createdAt: '2026-12-01T03:00:00Z',
    days: [
      {
        date: '2026-12-14',
        portion: 'full',
        amount: 1,
        periodStart: '2026-01-01',
        active: true,
        freedReason: null,
      },
      {
        date: '2026-12-15',
        portion: 'full',
        amount: 1,
        periodStart: '2026-01-01',
        active: true,
        freedReason: null,
      },
    ],
    periods: [{ periodStart: '2026-01-01', days: -2 }],
    can: {
      withdraw: false,
      requestCancellation: false,
      withdrawCancellation: false,
      replaceAttachment: false,
      hrCancel: false,
    },
  }
}

/**
 * Leave requests (LEV-04, LEV-05): the requestable types, the preview, submission with an
 * Idempotency-Key (which also opens an approval instance waiting for Siti), the detail with the
 * caller's `can`, withdrawal, cancellation requests and the attachment link.
 */
export function registerLeaveRequests(api: MockApi): void {
  const typesOf = (companyId: string): LeaveType[] => {
    let state = api.leave.get(companyId)
    if (!state) {
      state = defaultLeaveState()
      api.leave.set(companyId, state)
    }
    return state.types
  }
  const employeeOf = (companyId: string) =>
    (api.employees.get(companyId) ?? []).find((employee) => employee.person.id === api.me?.user.id)
  const asEmployee = (
    request: MockRequest,
    respond: (companyId: string, employee: { id: string; fullName: string }) => MockResponse,
  ): MockResponse => {
    if (!api.me) return problemResponse(401, 'UNAUTHENTICATED')
    const companyId = request.request.headers()['x-company-id'] ?? ''
    const employee = employeeOf(companyId)
    if (!employee) return problemResponse(403, 'NOT_AN_EMPLOYEE')
    return respond(companyId, { id: employee.id, fullName: employee.person.fullName })
  }
  const viewOf = (leave: MockLeaveRequest): LeaveRequestDetail => {
    const mine = leave.userId === api.me?.user.id
    const { detail } = leave
    // LEV-08: HR cancels any pending or approved request.
    const manages = Boolean(
      api.me?.companies
        .find((company) => company.id === leave.companyId)
        ?.permissions.includes('leave.request.manage'),
    )
    return {
      ...detail,
      can: {
        withdraw: mine && detail.status === 'pending',
        requestCancellation:
          mine && detail.status === 'approved' && detail.cancellation?.status !== 'pending',
        withdrawCancellation: mine && detail.cancellation?.status === 'pending',
        replaceAttachment: mine && detail.status === 'pending',
        hrCancel: manages && (detail.status === 'pending' || detail.status === 'approved'),
      },
    }
  }
  const find = (companyId: string, id: string | undefined) =>
    api.leaveRequests.find((leave) => leave.companyId === companyId && leave.detail.id === id)
  api.leaveRequestView = viewOf

  api.on('GET', '/api/v1/me/leave/types', (request) =>
    asEmployee(request, (companyId) => ({
      json: typesOf(companyId)
        .filter((type) => !type.archived && type.policy.selfService)
        .map((type) => ({
          id: type.id,
          code: type.code,
          name: type.name,
          category: type.category,
          color: type.color,
          description: type.description,
          paid: type.paid,
          eligible: true,
          eligibleFrom: '2026-01-01',
          ruleLine: type.ruleLine,
          rules: {
            counting: type.policy.counting,
            tracksBalance: type.policy.tracksBalance,
            allowHalfDay: type.policy.allowHalfDay,
            minNoticeDays: type.policy.minNoticeDays,
            maxBackdateDays: type.policy.maxBackdateDays,
            maxDaysPerRequest: type.policy.maxDaysPerRequest,
            periodLimitDays: type.policy.periodLimitDays,
            periodLimitUnit: type.policy.periodLimitUnit,
            attachmentMode: type.policy.attachmentMode,
            attachmentRequiredFromDays: type.policy.attachmentRequiredFromDays,
            eligibleGender: type.policy.eligibleGender,
          },
        })) satisfies MyLeaveTypeList,
    })),
  )
  api.on('POST', '/api/v1/leave-requests/preview', (request) =>
    asEmployee(request, (companyId) => {
      const input = request.body as LeavePreviewInput
      const type = typesOf(companyId).find((candidate) => candidate.id === input.leaveTypeId)
      if (!type) return problemResponse(422, 'LEAVE_TYPE_UNAVAILABLE')
      return { json: previewOf(type, input) satisfies LeavePreview }
    }),
  )
  api.on('POST', '/api/v1/leave-requests', (request) =>
    asEmployee(request, (companyId, employee) => {
      const key = request.request.headers()['idempotency-key']
      if (!key) return problemResponse(422, 'IDEMPOTENCY_KEY_REQUIRED')
      const replay = api.leaveRequests.find((leave) => leave.detail.id === `req-${key}`)
      if (replay) return { json: viewOf(replay) }
      if (api.leaveSubmitResponder) {
        const answer = api.leaveSubmitResponder(request.body as SubmitLeaveRequest)
        if (answer) return answer
      }
      const body = request.body as SubmitLeaveRequest
      const type = typesOf(companyId).find((candidate) => candidate.id === body.leaveTypeId)
      if (!type) return problemResponse(422, 'LEAVE_TYPE_UNAVAILABLE')
      const preview = previewOf(type, body)
      const blocking = preview.errors[0]
      if (blocking) {
        return { status: 422, json: { ...problem(422, blocking.code), ...blocking } }
      }
      if (preview.attachment.required && !body.attachmentFileId) {
        return problemResponse(422, 'LEAVE_ATTACHMENT_REQUIRED')
      }
      const id = `01938000-0000-7000-8000-${String(Date.now()).slice(-12)}`
      const approvalId = `01938000-0000-7000-8000-${String(Date.now() + 1).slice(-12)}`
      const approval: ApprovalDetail = {
        ...dewiLeaveApproval(),
        id: approvalId,
        requestId: id,
        totalSteps: 1,
        submittedAt: new Date().toISOString(),
        stepStartedAt: new Date().toISOString(),
        card: {
          ...dewiLeaveApproval().card,
          title: type.name,
          subtitle: `${preview.daysCount} hari kerja`,
          period: { from: body.startDate, to: body.endDate },
          link: `leave/requests/${id}`,
        },
        steps: [dewiLeaveApproval().steps[0] as ApprovalDetail['steps'][number]],
      }
      api.approvals.push({ companyId, detail: approval })
      const detail: LeaveRequestDetail = {
        ...dewiApprovedLeave(),
        id,
        employee,
        leaveType: {
          id: type.id,
          code: type.code,
          name: type.name,
          color: type.color,
          category: type.category,
        },
        startDate: body.startDate,
        endDate: body.endDate,
        halfDayPart: body.halfDayPart ?? null,
        daysCount: preview.daysCount,
        reason: body.reason,
        status: 'pending',
        attachment: body.attachmentFileId
          ? {
              fileName: 'surat-dokter.png',
              mimeType: api.files.get(body.attachmentFileId)?.mimeType ?? 'image/png',
            }
          : null,
        handover: body.handoverEmployeeId
          ? {
              employeeId: body.handoverEmployeeId,
              fullName:
                (api.employees.get(companyId) ?? []).find(
                  (candidate) => candidate.id === body.handoverEmployeeId,
                )?.person.fullName ?? 'Rekan',
            }
          : null,
        approval: {
          id: approvalId,
          status: 'pending',
          currentStep: 1,
          totalSteps: 1,
          pendingApprovers: [{ userId: ids.companyAdmin, fullName: 'Siti Rahma' }],
          needsAssignment: false,
        },
        decidedAt: null,
        createdAt: new Date().toISOString(),
        days: preview.days
          .filter((day) => day.counted)
          .map((day) => ({
            date: day.date,
            portion: body.halfDayPart ?? 'full',
            amount: day.amount,
            periodStart: day.periodStart,
            active: true,
            freedReason: null,
          })),
        periods: type.policy.tracksBalance
          ? [{ periodStart: `${body.startDate.slice(0, 4)}-01-01`, days: 0 }]
          : [],
      }
      const leave = { companyId, userId: api.me?.user.id ?? '', detail }
      api.leaveRequests.push(leave)
      return { status: 201, json: viewOf(leave) }
    }),
  )
  api.on('GET', '/api/v1/leave-requests/:id', (request) => {
    if (!api.me) return problemResponse(401, 'UNAUTHENTICATED')
    const companyId = request.request.headers()['x-company-id'] ?? ''
    const leave = find(companyId, request.params.id)
    return leave ? { json: viewOf(leave) } : problemResponse(404, 'NOT_FOUND')
  })
  api.on('POST', '/api/v1/leave-requests/:id/withdraw', (request) =>
    asEmployee(request, (companyId) => {
      const leave = find(companyId, request.params.id)
      if (!leave) return problemResponse(404, 'NOT_FOUND')
      if (leave.detail.status !== 'pending') return problemResponse(409, 'APPROVAL_ALREADY_DECIDED')
      leave.detail.status = 'cancelled'
      leave.detail.cancelKind = 'withdrawn'
      leave.detail.cancelledAt = new Date().toISOString()
      if (leave.detail.approval) leave.detail.approval.status = 'cancelled'
      const approval = api.approvals.find((item) => item.detail.id === leave.detail.approval?.id)
      if (approval) approval.detail.status = 'cancelled'
      return { json: viewOf(leave) }
    }),
  )
  api.on('POST', '/api/v1/leave-requests/:id/cancellations', (request) =>
    asEmployee(request, (companyId) => {
      const leave = find(companyId, request.params.id)
      if (!leave) return problemResponse(404, 'NOT_FOUND')
      if (leave.detail.status !== 'approved')
        return problemResponse(409, 'LEAVE_REQUEST_NOT_APPROVED')
      if (leave.detail.cancellation?.status === 'pending') {
        return problemResponse(409, 'LEAVE_CANCELLATION_PENDING')
      }
      const cancellation: LeaveCancellation = {
        id: `01938000-0000-7000-8000-${String(Date.now()).slice(-12)}`,
        leaveRequestId: leave.detail.id,
        reason: (request.body as RequestLeaveCancellation).reason,
        status: 'pending',
        approval: null,
        decidedAt: null,
        decisionNote: null,
        createdAt: new Date().toISOString(),
      }
      leave.detail.cancellation = cancellation
      return { status: 201, json: cancellation }
    }),
  )
  api.on('POST', '/api/v1/leave-cancellations/:id/withdraw', (request) =>
    asEmployee(request, (companyId) => {
      const leave = api.leaveRequests.find(
        (item) =>
          item.companyId === companyId && item.detail.cancellation?.id === request.params.id,
      )
      const cancellation = leave?.detail.cancellation
      if (!cancellation) return problemResponse(404, 'NOT_FOUND')
      cancellation.status = 'cancelled'
      return { json: cancellation }
    }),
  )
  api.on('GET', '/api/v1/leave-requests/:id/attachment', (request) => {
    const companyId = request.request.headers()['x-company-id'] ?? ''
    const leave = find(companyId, request.params.id)
    if (!leave?.detail.attachment) return problemResponse(404, 'NOT_FOUND')
    return {
      json: {
        url: 'https://storage.example.test/attachment',
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        fileName: leave.detail.attachment.fileName,
        mimeType: leave.detail.attachment.mimeType,
      } satisfies RequestAttachmentUrl,
    }
  })
}
