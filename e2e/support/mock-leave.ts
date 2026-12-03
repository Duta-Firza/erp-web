import type {
  CreateLeaveType,
  LeavePolicy,
  LeavePolicyPatch,
  LeaveSettings,
  LeaveType,
  LeaveTypeList,
  LeaveTypeTemplateList,
  UpdateLeaveSettings,
  UpdateLeaveType,
} from '../../src/api/generated/model'
import { problem } from '../../src/test/fixtures'
import {
  archivedPilgrimage,
  leaveSettingsFixture,
  leaveTemplateFixtures,
  leaveTypeFixtures,
} from '../../src/test/fixtures/leave'
import { type MockApi, type MockResponse, problemResponse } from './api'

/** The leave state of one company (LEV-01 onwards). */
export interface MockLeaveState {
  types: LeaveType[]
  settings: LeaveSettings
  templates: LeaveTypeTemplateList
}

export function defaultLeaveState(): MockLeaveState {
  return {
    types: [...leaveTypeFixtures(), archivedPilgrimage()],
    settings: leaveSettingsFixture(),
    templates: leaveTemplateFixtures(),
  }
}

function fieldError(path: string, code: string): MockResponse {
  return {
    status: 422,
    json: { ...problem(422, 'VALIDATION_FAILED'), errors: [{ path, code, message: code }] },
  }
}

/** The consistency rules of a policy (LEV-02), as the API checks them. */
function policyError(policy: LeavePolicy): MockResponse | undefined {
  if (policy.accrualMethod !== 'none' && policy.entitlementDays === null) {
    return fieldError('entitlementDays', 'entitlement_required')
  }
  if (!policy.tracksBalance && policy.accrualMethod !== 'none') {
    return fieldError('accrualMethod', 'balance_required')
  }
  if (policy.accrualMethod === 'milestone' && policy.milestoneYears === null) {
    return fieldError('milestoneYears', 'milestone_required')
  }
  if (policy.attachmentRequiredFromDays !== null && policy.attachmentMode !== 'optional') {
    return fieldError('attachmentRequiredFromDays', 'attachment_threshold_mode')
  }
  return undefined
}

/** A rule line in Indonesian, like the API's (a short version). */
function ruleLine(policy: LeavePolicy): string {
  const parts: string[] = []
  if (policy.tracksBalance && policy.entitlementDays !== null) {
    parts.push(`${policy.entitlementDays} hari/tahun`)
  }
  if (policy.maxDaysPerRequest !== null) parts.push(`Maks. ${policy.maxDaysPerRequest} hari`)
  if (policy.attachmentMode === 'required') parts.push('Lampiran wajib')
  if (policy.attachmentRequiredFromDays !== null) {
    parts.push(`Lampiran wajib mulai ${policy.attachmentRequiredFromDays} hari`)
  }
  if (policy.minNoticeDays > 0) parts.push(`pemberitahuan ${policy.minNoticeDays} hari`)
  if (policy.maxBackdateDays > 0) parts.push(`boleh mundur ${policy.maxBackdateDays} hari`)
  return parts.join(' · ') || 'Tanpa batas'
}

/**
 * Leave types, policies and settings (LEV-01, LEV-02) per company: the list with archived types on
 * request, create (custom or from a template), edit, policy edit with the consistency rules,
 * archive, restore, mark reviewed, the templates and the general settings.
 */
export function registerLeave(api: MockApi): void {
  const stateOf = (companyId: string): MockLeaveState => {
    let state = api.leave.get(companyId)
    if (!state) {
      state = defaultLeaveState()
      api.leave.set(companyId, state)
    }
    return state
  }
  const find = (companyId: string, id: string | undefined) =>
    stateOf(companyId).types.find((type) => type.id === id)

  api.on('GET', '/api/v1/leave-types', (request) =>
    api.requireTenant(request, 'leave.type.read', (companyId) => {
      const all = request.url.searchParams.get('includeArchived') === 'true'
      return {
        json: stateOf(companyId).types.filter(
          (type) => all || !type.archived,
        ) satisfies LeaveTypeList,
      }
    }),
  )
  api.on('GET', '/api/v1/leave-types/:id', (request) =>
    api.requireTenant(request, 'leave.type.read', (companyId) => {
      const type = find(companyId, request.params.id)
      return type ? { json: type } : problemResponse(404, 'NOT_FOUND')
    }),
  )
  api.on('POST', '/api/v1/leave-types', (request) =>
    api.requireTenant(request, 'leave.type.manage', (companyId) => {
      const state = stateOf(companyId)
      const body = request.body as CreateLeaveType
      const id = `01938000-0000-7000-8000-${String(Date.now()).slice(-12)}`
      if (body.templateCode) {
        const template = state.templates.find((item) => item.templateCode === body.templateCode)
        if (!template) return problemResponse(422, 'VALIDATION_FAILED')
        const created: LeaveType = {
          ...(leaveTypeFixtures()[2] as LeaveType),
          id,
          code: template.templateCode,
          name: template.name,
          category: template.category,
          templateCode: template.templateCode,
          ruleLine: template.summary,
          reviewed: false,
          reviewedAt: null,
        }
        state.types.push(created)
        state.templates = state.templates.filter((item) => item !== template)
        return { status: 201, json: created }
      }
      if (state.types.some((type) => type.code === body.code)) {
        return fieldError('code', 'LEAVE_TYPE_CODE_TAKEN')
      }
      const policy = {
        ...(leaveTypeFixtures()[2] as LeaveType).policy,
        ...body.policy,
      } as LeavePolicy
      const invalid = policyError(policy)
      if (invalid) return invalid
      const created: LeaveType = {
        id,
        code: body.code ?? '',
        name: body.name ?? '',
        category: body.category ?? 'other',
        color: body.color ?? 'blue',
        paid: body.paid ?? true,
        description: body.description ?? null,
        templateCode: null,
        reviewed: false,
        reviewedAt: null,
        sortOrder: 99,
        archived: false,
        policy,
        ruleLine: ruleLine(policy),
        pendingRequestCount: 0,
        balanceHolderCount: 0,
        updatedAt: new Date().toISOString(),
      }
      state.types.push(created)
      return { status: 201, json: created }
    }),
  )
  api.on('PATCH', '/api/v1/leave-types/:id', (request) =>
    api.requireTenant(request, 'leave.type.manage', (companyId) => {
      const type = find(companyId, request.params.id)
      if (!type) return problemResponse(404, 'NOT_FOUND')
      const body = request.body as UpdateLeaveType
      if (
        body.code &&
        stateOf(companyId).types.some((other) => other.id !== type.id && other.code === body.code)
      ) {
        return fieldError('code', 'LEAVE_TYPE_CODE_TAKEN')
      }
      Object.assign(type, body, { updatedAt: new Date().toISOString() })
      return { json: type }
    }),
  )
  api.on('PATCH', '/api/v1/leave-types/:id/policy', (request) =>
    api.requireTenant(request, 'leave.type.manage', (companyId) => {
      const type = find(companyId, request.params.id)
      if (!type) return problemResponse(404, 'NOT_FOUND')
      const policy = { ...type.policy, ...(request.body as LeavePolicyPatch) } as LeavePolicy
      const invalid = policyError(policy)
      if (invalid) return invalid
      type.policy = policy
      type.ruleLine = ruleLine(policy)
      return { json: type }
    }),
  )
  const lifecycle = (path: string, apply: (type: LeaveType) => MockResponse | undefined) =>
    api.on('POST', `/api/v1/leave-types/:id/${path}`, (request) =>
      api.requireTenant(request, 'leave.type.manage', (companyId) => {
        const type = find(companyId, request.params.id)
        if (!type) return problemResponse(404, 'NOT_FOUND')
        return apply(type) ?? { json: type }
      }),
    )
  lifecycle('archive', (type) => {
    if (type.archived) return problemResponse(409, 'LEAVE_TYPE_ALREADY_ARCHIVED')
    type.archived = true
    return undefined
  })
  lifecycle('restore', (type) => {
    if (!type.archived) return problemResponse(409, 'LEAVE_TYPE_NOT_ARCHIVED')
    type.archived = false
    return undefined
  })
  lifecycle('mark-reviewed', (type) => {
    type.reviewed = true
    type.reviewedAt = new Date().toISOString()
    return undefined
  })
  api.on('GET', '/api/v1/leave-type-templates', (request) =>
    api.requireTenant(request, 'leave.type.read', (companyId) => ({
      json: stateOf(companyId).templates satisfies LeaveTypeTemplateList,
    })),
  )
  api.on('GET', '/api/v1/leave-settings', (request) =>
    api.requireTenant(request, 'leave.type.read', (companyId) => ({
      json: stateOf(companyId).settings satisfies LeaveSettings,
    })),
  )
  api.on('PATCH', '/api/v1/leave-settings', (request) =>
    api.requireTenant(request, 'leave.type.manage', (companyId) => {
      const state = stateOf(companyId)
      const body = request.body as UpdateLeaveSettings
      if (body.leaveYearBasis && state.settings.basisLocked) {
        return problemResponse(409, 'LEAVE_YEAR_BASIS_LOCKED')
      }
      state.settings = { ...state.settings, ...body, updatedAt: new Date().toISOString() }
      return { json: state.settings }
    }),
  )
}
