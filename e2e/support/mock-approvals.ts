import type {
  ApprovalDetail,
  ApprovalFlow,
  ApprovalFlowList,
  ApprovalFlowPreview,
  ApprovalFlowPreviewStepsItem,
  ApprovalList,
  ApprovalListItem,
  ApprovalRequestType,
  ApprovalRequestTypeList,
  ApprovalStepResolver,
  ApprovalSummary,
  ApprovalsSummary,
  ApproveApproval,
  BulkApprove,
  BulkApproveResult,
  MyApprovalsSummary,
  PreviewApprovalFlow,
  ReassignApproval,
  RejectApproval,
  SaveApprovalFlow,
} from '../../src/api/generated/model'
import { problem } from '../../src/test/fixtures'
import { approvalFlowFixtures, defaultFlow, resolverLabel } from '../../src/test/fixtures/approvals'
import { type MockApi, type MockRequest, type MockResponse, problemResponse } from './api'

const REQUEST_TYPES: ApprovalRequestType[] = [
  'leave_request',
  'leave_cancellation',
  'attendance_correction',
]

/** An approval instance of the mock, with the company it belongs to. */
export interface MockApproval {
  companyId: string
  detail: ApprovalDetail
}

function summaryOf(detail: ApprovalDetail): ApprovalSummary {
  const current = detail.steps.find((step) => step.step === detail.currentStep)
  return {
    id: detail.id,
    requestType: detail.requestType,
    requestId: detail.requestId,
    status: detail.status,
    currentStep: detail.currentStep,
    totalSteps: detail.steps.length,
    pendingApprovers: (current?.assignees ?? [])
      .filter((assignee) => assignee.status === 'pending')
      .map(({ userId, fullName }) => ({ userId, fullName })),
    needsAssignment: detail.needsAssignment,
  }
}

/**
 * Approval flows and instances (APR-01): the flows of each company with their editor and a small
 * preview engine, the instance detail with the caller's `can`, and the decisions, withdrawal and
 * reassignment, answering like the engine (first decision wins, 409 with who decided).
 */
export function registerApprovals(api: MockApi): void {
  const flowsOf = (companyId: string): ApprovalFlow[] => {
    let flows = api.approvalFlows.get(companyId)
    if (!flows) {
      flows = approvalFlowFixtures()
      api.approvalFlows.set(companyId, flows)
    }
    return flows
  }
  const tenant = (
    request: MockRequest,
    permission: Parameters<MockApi['requireTenant']>[1],
    respond: (companyId: string) => MockResponse | Promise<MockResponse>,
  ) => api.requireTenant(request, permission, respond)
  /** A tenant route without a permission: a member of the company. */
  const member = (request: MockRequest, respond: (companyId: string) => MockResponse) => {
    if (!api.me) return problemResponse(401, 'UNAUTHENTICATED')
    const companyId = request.request.headers()['x-company-id']
    if (!companyId) return problemResponse(403, 'TENANT_REQUIRED')
    if (!api.me.companies.some((company) => company.id === companyId)) {
      return problemResponse(403, 'TENANT_FORBIDDEN')
    }
    return respond(companyId)
  }

  api.on('GET', '/api/v1/approval-request-types', (request) =>
    member(request, () => ({
      json: REQUEST_TYPES.map((type) => ({
        type,
        module: type === 'attendance_correction' ? 'attendance' : 'leave',
      })) satisfies ApprovalRequestTypeList,
    })),
  )
  api.on('GET', '/api/v1/approval-flows', (request) =>
    tenant(request, 'approvals.flow.read', (companyId) => ({
      json: flowsOf(companyId) satisfies ApprovalFlowList,
    })),
  )
  api.on('GET', '/api/v1/approval-flows/:requestType', (request) =>
    tenant(request, 'approvals.flow.read', (companyId) => {
      const flow = flowsOf(companyId).find(
        (item) => item.requestType === request.params.requestType,
      )
      return flow ? { json: flow } : problemResponse(404, 'NOT_FOUND')
    }),
  )
  api.on('PUT', '/api/v1/approval-flows/:requestType', (request) =>
    tenant(request, 'approvals.flow.manage', (companyId) => {
      const body = request.body as SaveApprovalFlow
      const duplicate = body.steps.findIndex((step, index) =>
        body.steps.some(
          (other, otherIndex) =>
            otherIndex < index && JSON.stringify(other.resolver) === JSON.stringify(step.resolver),
        ),
      )
      if (duplicate !== -1) {
        return {
          status: 422,
          json: {
            ...problem(422, 'VALIDATION_FAILED'),
            errors: [
              { path: `steps.${duplicate}.resolver`, code: 'duplicate_step', message: 'duplicate' },
            ],
          },
        }
      }
      const saved: ApprovalFlow = {
        ...defaultFlow(request.params.requestType as ApprovalRequestType),
        steps: body.steps.map((step) => ({
          resolver: step.resolver,
          label: labelOf(api, companyId, step.resolver),
        })),
        skipRepeatedApprover: body.skipRepeatedApprover,
        isDefault: false,
        updatedAt: new Date().toISOString(),
        updatedBy: api.me ? { id: api.me.user.id, fullName: api.me.user.fullName } : null,
      }
      api.approvalFlows.set(
        companyId,
        flowsOf(companyId).map((flow) => (flow.requestType === saved.requestType ? saved : flow)),
      )
      return { json: saved }
    }),
  )
  api.on('POST', '/api/v1/approval-flows/:requestType/reset', (request) =>
    tenant(request, 'approvals.flow.manage', (companyId) => {
      const reset = defaultFlow(request.params.requestType as ApprovalRequestType)
      api.approvalFlows.set(
        companyId,
        flowsOf(companyId).map((flow) => (flow.requestType === reset.requestType ? reset : flow)),
      )
      return { json: reset }
    }),
  )
  api.on('POST', '/api/v1/approval-flows/:requestType/preview', (request) =>
    tenant(request, 'approvals.flow.manage', (companyId) => {
      const body = request.body as PreviewApprovalFlow
      const flow = flowsOf(companyId).find(
        (item) => item.requestType === request.params.requestType,
      )
      const steps = body.steps ?? flow?.steps ?? []
      return {
        json: previewOf(api, companyId, body.employeeId, steps, body.skipRepeatedApprover ?? true),
      }
    }),
  )

  const find = (companyId: string, id: string | undefined) =>
    api.approvals.find((approval) => approval.companyId === companyId && approval.detail.id === id)
  /** The caller's view of an instance: `can` from the steps, the requester and the permissions. */
  const viewOf = (approval: MockApproval): ApprovalDetail | undefined => {
    const me = api.me
    if (!me) return undefined
    const { detail } = approval
    const company = me.companies.find((candidate) => candidate.id === approval.companyId)
    const reads = company?.permissions.includes('approvals.request.read') ?? false
    const manages = company?.permissions.includes('approvals.request.manage') ?? false
    const assignee = detail.steps.some((step) =>
      step.assignees.some((candidate) => candidate.userId === me.user.id),
    )
    const requester = detail.requester.userId === me.user.id
    if (!reads && !assignee && !requester) return undefined
    const pending = detail.status === 'pending'
    const deciding =
      pending &&
      detail.steps.some(
        (step) =>
          step.step === detail.currentStep &&
          step.assignees.some(
            (candidate) => candidate.userId === me.user.id && candidate.status === 'pending',
          ),
      )
    return {
      ...detail,
      can: {
        approve: deciding,
        reject: deciding,
        withdraw: pending && requester,
        reassign: pending && manages,
      },
    }
  }
  const decided = (detail: ApprovalDetail): MockResponse => {
    const last = [...detail.history].reverse().find((entry) => entry.action !== 'submit')
    return {
      status: 409,
      json: {
        ...problem(409, 'APPROVAL_ALREADY_DECIDED'),
        approvalStatus: detail.status,
        decidedBy: last?.actor.fullName ? { fullName: last.actor.fullName } : null,
        decidedAt: detail.decidedAt ?? last?.actedAt ?? null,
      },
    }
  }

  api.on('GET', '/api/v1/approvals/:id', (request) =>
    member(request, (companyId) => {
      const approval = find(companyId, request.params.id)
      const view = approval && viewOf(approval)
      return view ? { json: view } : problemResponse(404, 'NOT_FOUND')
    }),
  )
  /** One decision by the signed-in user, as the engine makes it (first decision wins). */
  const decideAs = (
    approval: MockApproval,
    outcome: 'approve' | 'reject',
    stepNumber: number,
    text: string | null,
  ): MockResponse => {
    const me = api.me
    if (!me) return problemResponse(401, 'UNAUTHENTICATED')
    if (api.approvalResponder) {
      const answer = api.approvalResponder(approval, outcome)
      if (answer) return answer
    }
    const { detail } = approval
    if (detail.status !== 'pending' || stepNumber !== detail.currentStep) return decided(detail)
    const step = detail.steps.find((candidate) => candidate.step === stepNumber)
    const mine = step?.assignees.find(
      (candidate) => candidate.userId === me.user.id && candidate.status === 'pending',
    )
    if (!step || !mine) return problemResponse(403, 'APPROVAL_NOT_APPROVER')
    const now = new Date().toISOString()
    for (const assignee of step.assignees) {
      if (assignee.status === 'pending') assignee.status = 'superseded'
    }
    mine.status = outcome === 'approve' ? 'approved' : 'rejected'
    step.status = outcome === 'approve' ? 'approved' : 'rejected'
    step.decidedAt = now
    detail.history.push({
      id: `01938000-0000-7000-8000-${String(Date.now()).slice(-8)}${String(detail.history.length).padStart(4, '0')}`,
      action: outcome,
      step: step.step,
      actor: { type: 'user', userId: me.user.id, fullName: me.user.fullName },
      reason: text,
      reasonCode: null,
      metadata: null,
      actedAt: now,
    })
    const next = detail.steps.find((candidate) => candidate.step === step.step + 1)
    if (outcome === 'approve' && next) {
      next.status = 'pending'
      next.assignees = api.nextApprovers.map((person) => ({
        ...person,
        source: 'resolver' as const,
        status: 'pending' as const,
      }))
      detail.currentStep = next.step
      detail.stepStartedAt = now
    } else {
      detail.status = outcome === 'approve' ? 'approved' : 'rejected'
      detail.currentStep = null
      detail.decidedAt = now
      for (const later of detail.steps) {
        if (later.status === 'waiting') later.status = 'cancelled'
      }
    }
    return { json: summaryOf(detail) }
  }
  const decide = (request: MockRequest, outcome: 'approve' | 'reject') =>
    member(request, (companyId) => {
      const approval = find(companyId, request.params.id)
      if (!approval || !api.me || !viewOf(approval)) return problemResponse(404, 'NOT_FOUND')
      const body = request.body as ApproveApproval | RejectApproval
      const text =
        outcome === 'approve'
          ? ((body as ApproveApproval).note ?? null)
          : (body as RejectApproval).reason
      return decideAs(approval, outcome, body.step, text)
    })
  api.on('POST', '/api/v1/approvals/:id/approve', (request) => decide(request, 'approve'))
  api.on('POST', '/api/v1/approvals/:id/reject', (request) => decide(request, 'reject'))
  api.on('POST', '/api/v1/approvals/:id/withdraw', (request) =>
    member(request, (companyId) => {
      const approval = find(companyId, request.params.id)
      const me = api.me
      if (!approval || !me || !viewOf(approval)) return problemResponse(404, 'NOT_FOUND')
      const { detail } = approval
      if (detail.requester.userId !== me.user.id)
        return problemResponse(403, 'APPROVAL_NOT_REQUESTER')
      if (detail.status !== 'pending') return decided(detail)
      const now = new Date().toISOString()
      detail.status = 'cancelled'
      detail.cancelReason = 'withdrawn'
      detail.currentStep = null
      detail.decidedAt = now
      for (const step of detail.steps) {
        if (step.status === 'pending' || step.status === 'waiting') step.status = 'cancelled'
        for (const assignee of step.assignees) {
          if (assignee.status === 'pending') assignee.status = 'superseded'
        }
      }
      detail.history.push({
        id: `01938000-0000-7000-8000-${String(Date.now()).slice(-12)}`,
        action: 'cancel',
        step: null,
        actor: { type: 'user', userId: me.user.id, fullName: me.user.fullName },
        reason: null,
        reasonCode: 'withdrawn',
        metadata: null,
        actedAt: now,
      })
      return { json: summaryOf(detail) }
    }),
  )
  api.on('POST', '/api/v1/approvals/:id/reassign', (request) =>
    tenant(request, 'approvals.request.manage', (companyId) => {
      const approval = find(companyId, request.params.id)
      if (!approval) return problemResponse(404, 'NOT_FOUND')
      const { detail } = approval
      const body = request.body as ReassignApproval
      if (detail.status !== 'pending' || body.step !== detail.currentStep) return decided(detail)
      if (body.userIds.includes(detail.requester.userId)) {
        return problemResponse(422, 'REASSIGN_TARGET_INVALID')
      }
      const step = detail.steps.find((candidate) => candidate.step === body.step)
      if (!step) return problemResponse(404, 'NOT_FOUND')
      for (const assignee of step.assignees) {
        if (assignee.status === 'pending') assignee.status = 'removed'
      }
      for (const userId of body.userIds) {
        step.assignees.push({
          userId,
          fullName: personName(api, userId),
          source: 'reassigned',
          status: 'pending',
        })
      }
      detail.needsAssignment = false
      detail.history.push({
        id: `01938000-0000-7000-8000-${String(Date.now()).slice(-12)}`,
        action: 'reassign',
        step: step.step,
        actor: {
          type: 'user',
          userId: api.me?.user.id ?? null,
          fullName: api.me?.user.fullName ?? null,
        },
        reason: body.reason,
        reasonCode: null,
        metadata: null,
        actedAt: new Date().toISOString(),
      })
      return { json: summaryOf(detail) }
    }),
  )
  /** Whether the signed-in user may decide the current step. */
  const waitsForMe = (approval: MockApproval) =>
    approval.detail.status === 'pending' &&
    approval.detail.steps.some(
      (step) =>
        step.step === approval.detail.currentStep &&
        step.assignees.some(
          (assignee) => assignee.userId === api.me?.user.id && assignee.status === 'pending',
        ),
    )
  const itemOf = (approval: MockApproval): ApprovalListItem => {
    const { detail } = approval
    const current = detail.steps.find((step) => step.step === detail.currentStep)
    const mine = [...detail.history]
      .reverse()
      .find(
        (entry) =>
          (entry.action === 'approve' || entry.action === 'reject') &&
          entry.actor.userId === api.me?.user.id,
      )
    return {
      id: detail.id,
      requestType: detail.requestType,
      requestId: detail.requestId,
      status: detail.status,
      step: detail.currentStep,
      totalSteps: detail.totalSteps,
      requester: detail.requester,
      card: detail.card,
      submittedAt: detail.submittedAt,
      stepStartedAt: detail.stepStartedAt,
      decidedAt: detail.decidedAt,
      needsAssignment: detail.needsAssignment,
      pendingApprovers: (current?.assignees ?? [])
        .filter((assignee) => assignee.status === 'pending')
        .map(({ userId, fullName }) => ({ userId, fullName })),
      myAction:
        mine && (mine.action === 'approve' || mine.action === 'reject')
          ? {
              action: mine.action,
              step: mine.step ?? 0,
              reason: mine.reason,
              actedAt: mine.actedAt,
            }
          : null,
    }
  }
  const page = (items: ApprovalListItem[]): MockResponse => ({
    json: { data: items, nextCursor: null } satisfies ApprovalList,
  })
  const inCompany = (companyId: string) =>
    api.approvals.filter((approval) => approval.companyId === companyId)

  api.on('GET', '/api/v1/approvals/summary', (request) =>
    member(request, (companyId) => {
      const waiting = inCompany(companyId).filter(waitsForMe)
      const byType = new Map<ApprovalRequestType, number>()
      for (const approval of waiting) {
        byType.set(approval.detail.requestType, (byType.get(approval.detail.requestType) ?? 0) + 1)
      }
      const company = api.me?.companies.find((candidate) => candidate.id === companyId)
      return {
        json: {
          pending: waiting.length,
          byType: [...byType].map(([requestType, count]) => ({ requestType, count })),
          canApprove: company?.canApprove ?? false,
        } satisfies ApprovalsSummary,
      }
    }),
  )
  api.on('GET', '/api/v1/approvals/inbox', (request) =>
    member(request, (companyId) => {
      const params = request.url.searchParams
      const type = params.get('requestType')
      const q = (params.get('q') ?? '').toLowerCase()
      const decidedView = params.get('view') === 'decided'
      const items = inCompany(companyId)
        .filter((approval) =>
          decidedView
            ? approval.detail.history.some(
                (entry) =>
                  (entry.action === 'approve' || entry.action === 'reject') &&
                  entry.actor.userId === api.me?.user.id,
              )
            : waitsForMe(approval),
        )
        .filter((approval) => !type || approval.detail.requestType === type)
        .filter((approval) => approval.detail.requester.fullName.toLowerCase().includes(q))
        .map(itemOf)
      items.sort((a, b) =>
        decidedView
          ? (b.myAction?.actedAt ?? '').localeCompare(a.myAction?.actedAt ?? '')
          : (a.stepStartedAt ?? '').localeCompare(b.stepStartedAt ?? ''),
      )
      return page(items)
    }),
  )
  api.on('GET', '/api/v1/approvals/mine', (request) =>
    member(request, (companyId) => {
      const params = request.url.searchParams
      const type = params.get('requestType')
      const status = params.get('status')
      return page(
        inCompany(companyId)
          .filter((approval) => approval.detail.requester.userId === api.me?.user.id)
          .filter((approval) => !type || approval.detail.requestType === type)
          .filter((approval) => !status || approval.detail.status === status)
          .map(itemOf)
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
      )
    }),
  )
  api.on('GET', '/api/v1/approvals', (request) =>
    tenant(request, 'approvals.request.read', (companyId) => {
      const params = request.url.searchParams
      const type = params.get('requestType')
      const status = params.get('status')
      const requester = params.get('requesterEmployeeId')
      const unassigned = params.get('needsAssignment') === 'true'
      const waitingDays = Number(params.get('waitingDays') ?? 0)
      const cutoff = Date.now() - waitingDays * 24 * 3600_000
      return page(
        inCompany(companyId)
          .filter((approval) => !type || approval.detail.requestType === type)
          .filter((approval) => !status || approval.detail.status === status)
          .filter((approval) => !requester || approval.detail.requester.employeeId === requester)
          .filter((approval) => !unassigned || approval.detail.needsAssignment)
          .filter(
            (approval) =>
              !waitingDays ||
              (approval.detail.status === 'pending' &&
                new Date(approval.detail.stepStartedAt ?? 0).getTime() <= cutoff),
          )
          .map(itemOf)
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
      )
    }),
  )
  api.on('POST', '/api/v1/approvals/bulk-approve', (request) =>
    member(request, (companyId) => {
      const body = request.body as BulkApprove
      const results: BulkApproveResult['results'] = body.items.map((item) => {
        const approval = find(companyId, item.id)
        if (!approval) return { id: item.id, result: 'failed', code: 'NOT_FOUND', detail: null }
        const answer = decideAs(approval, 'approve', item.step, body.note ?? null)
        if ((answer.status ?? 200) >= 400) {
          const problemBody = answer.json as { code?: string; detail?: string }
          return {
            id: item.id,
            result: 'failed',
            code: problemBody.code ?? 'FAILED',
            detail: problemBody.detail ?? null,
          }
        }
        return {
          id: item.id,
          result: approval.detail.status === 'approved' ? 'approved' : 'advanced',
          code: null,
          detail: null,
        }
      })
      return { json: { results } satisfies BulkApproveResult }
    }),
  )
  api.on('GET', '/api/v1/me/approvals/summary', () => {
    const me = api.me
    if (!me) return problemResponse(401, 'UNAUTHENTICATED')
    const counts = me.companies.map((company) => ({
      companyId: company.id,
      pending: inCompany(company.id).filter(waitsForMe).length,
    }))
    return { json: counts.filter((entry) => entry.pending > 0) satisfies MyApprovalsSummary }
  })
}

/** The name of a person (user) the mock knows, from the employees or the accounts. */
function personName(api: MockApi, userId: string): string {
  for (const employees of api.employees.values()) {
    const found = employees.find((employee) => employee.person.id === userId)
    if (found) return found.person.fullName
  }
  return (
    Object.values(api.accounts).find((account) => account.user.id === userId)?.user.fullName ??
    'Pengguna'
  )
}

function labelOf(api: MockApi, companyId: string, resolver: ApprovalStepResolver): string {
  if (resolver.type === 'position') {
    return (
      api.positions.get(companyId)?.find((position) => position.id === resolver.positionId)
        ?.title ?? resolverLabel(resolver)
    )
  }
  if (resolver.type === 'user') return personName(api, resolver.userId)
  return resolverLabel(resolver)
}

/**
 * A small version of the engine's resolution (APR-01) for "Coba alur": the manager chain, the role
 * holders, the position holders and named users, then the self skip, the HR fallback and the
 * repeated-approver skip.
 */
function previewOf(
  api: MockApi,
  companyId: string,
  employeeId: string,
  steps: readonly { resolver: ApprovalStepResolver }[],
  skipRepeated: boolean,
): ApprovalFlowPreview {
  const employees = api.employees.get(companyId) ?? []
  const requester = employees.find((employee) => employee.id === employeeId)
  const person = (id: string | undefined) => employees.find((employee) => employee.id === id)
  const approver = (userId: string) => ({
    userId,
    fullName: personName(api, userId),
    avatarUrl: null,
  })
  const roleHolders = (role: string) =>
    (api.companyRoles.get(companyId) ?? [])
      .filter((member) => member.roles.some((held) => held.roleCode === role))
      .map((member) => member.user.id)
  const approved = new Set<string>()
  const result: ApprovalFlowPreviewStepsItem[] = steps.map(({ resolver }, index) => {
    let users: string[] = []
    if (resolver.type === 'direct_manager' || resolver.type === 'manager_level_n') {
      let current = requester
      const levels = resolver.type === 'direct_manager' ? 1 : resolver.level
      for (let level = 0; level < levels && current; level += 1)
        current = person(current.manager?.id)
      users = current ? [current.person.id] : []
    } else if (resolver.type === 'role') {
      users = roleHolders(resolver.role)
    } else if (resolver.type === 'position') {
      users = employees
        .filter((employee) =>
          employee.positions.some((held) => held.active && held.positionId === resolver.positionId),
        )
        .map((employee) => employee.person.id)
    } else {
      users = [resolver.userId]
    }
    const self = requester?.person.id
    const step = index + 1
    if (users.length > 0 && users.every((user) => user === self)) {
      return { step, outcome: 'skip', source: null, skipReason: 'self', approvers: [] }
    }
    let source: ApprovalFlowPreviewStepsItem['source'] = 'resolver'
    users = users.filter((user) => user !== self)
    if (users.length === 0) {
      users = roleHolders('hr_admin').filter((user) => user !== self)
      source = 'fallback_hr_admin'
      if (users.length === 0) {
        users = roleHolders('company_admin').filter((user) => user !== self)
        source = 'fallback_company_admin'
      }
    }
    if (users.length === 0) {
      return { step, outcome: 'needs_assignment', source: null, skipReason: null, approvers: [] }
    }
    if (skipRepeated && users.every((user) => approved.has(user))) {
      return { step, outcome: 'skip', source: null, skipReason: 'already_approved', approvers: [] }
    }
    for (const user of users) approved.add(user)
    return { step, outcome: 'approvers', source, skipReason: null, approvers: users.map(approver) }
  })
  return { steps: result }
}
