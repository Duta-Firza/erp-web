/*
 * Approvals (APR-01, APR-02) for the unit tests and the e2e mock, typed with the generated models.
 * Relative imports only: the e2e project has no `@/` alias.
 */
import type {
  ApprovalDetail,
  ApprovalFlow,
  ApprovalRequestType,
  ApprovalStepResolver,
} from '../../api/generated/model'
import { employeeIds, personIds } from './employees'
import { ids } from './index'
import { positionIds } from './positions'

export const approvalIds = {
  dewiLeave: '01938000-0000-7000-8000-00000000a001',
  jokoCorrection: '01938000-0000-7000-8000-00000000a002',
  dewiLeaveRequest: '01938000-0000-7000-8000-00000000b001',
  jokoCorrectionRequest: '01938000-0000-7000-8000-00000000b002',
} as const

/** The label of a resolver, as the API renders it in Indonesian. */
export function resolverLabel(resolver: ApprovalStepResolver): string {
  switch (resolver.type) {
    case 'direct_manager':
      return 'Atasan langsung'
    case 'manager_level_n':
      return `Atasan tingkat ke-${resolver.level}`
    case 'role':
      return resolver.role === 'hr_admin' ? 'HR Admin' : 'Admin Perusahaan'
    case 'position':
      return resolver.positionId === positionIds.hrManager ? 'Manajer HR' : 'Jabatan'
    case 'user':
      return resolver.userId === personIds.andi ? 'Andi Wijaya' : 'Orang tertentu'
  }
}

export function defaultFlow(requestType: ApprovalRequestType): ApprovalFlow {
  return {
    requestType,
    steps: [{ resolver: { type: 'direct_manager' }, label: 'Atasan langsung' }],
    skipRepeatedApprover: true,
    isDefault: true,
    updatedAt: null,
    updatedBy: null,
    warnings: [],
    references: { users: [], positions: [] },
  }
}

/** DF's flows: leave on the default, corrections through the Company Admins (nobody holds it). */
export function approvalFlowFixtures(): ApprovalFlow[] {
  return [
    defaultFlow('leave_request'),
    defaultFlow('leave_cancellation'),
    {
      requestType: 'attendance_correction',
      steps: [
        { resolver: { type: 'direct_manager' }, label: 'Atasan langsung' },
        { resolver: { type: 'role', role: 'company_admin' }, label: 'Admin Perusahaan' },
      ],
      skipRepeatedApprover: true,
      isDefault: false,
      updatedAt: '2026-12-02T03:00:00Z',
      updatedBy: { id: ids.companyAdmin, fullName: 'Siti Rahma' },
      warnings: [{ step: 2, code: 'role_unassigned' }],
      references: { users: [], positions: [] },
    },
  ]
}

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()

/** Dewi's annual leave, waiting for Siti (step 1 of 2), then the HR Admins. */
export function dewiLeaveApproval(): ApprovalDetail {
  return {
    id: approvalIds.dewiLeave,
    requestType: 'leave_request',
    requestId: approvalIds.dewiLeaveRequest,
    status: 'pending',
    currentStep: 1,
    totalSteps: 2,
    submittedAt: minutesAgo(60 * 50),
    needsAssignment: false,
    cancelReason: null,
    stepStartedAt: minutesAgo(60 * 50),
    decidedAt: null,
    requester: {
      userId: personIds.dewi,
      employeeId: employeeIds.dewi,
      fullName: 'Dewi Lestari',
      avatarUrl: null,
      positionTitle: 'Staf Akuntansi',
    },
    card: {
      title: 'Cuti tahunan',
      subtitle: '3 hari kerja',
      period: { from: '2026-12-21', to: '2026-12-23' },
      link: `leave/requests/${approvalIds.dewiLeaveRequest}`,
      facts: [
        { label: 'Sisa saldo setelah cuti', value: '7 hari' },
        { label: 'Pengganti', value: 'Joko Susilo' },
        { label: 'Alasan', value: 'Acara keluarga di Yogyakarta.' },
      ],
      requestStatus: null,
    },
    steps: [
      {
        step: 1,
        resolver: { type: 'direct_manager' },
        status: 'pending',
        skipReason: null,
        decidedAt: null,
        assignees: [
          {
            userId: ids.companyAdmin,
            fullName: 'Siti Rahma',
            source: 'resolver',
            status: 'pending',
          },
        ],
      },
      {
        step: 2,
        resolver: { type: 'role', role: 'hr_admin' },
        status: 'waiting',
        skipReason: null,
        decidedAt: null,
        assignees: [],
      },
    ],
    history: [
      {
        id: '01938000-0000-7000-8000-00000000c101',
        action: 'submit',
        step: null,
        actor: { type: 'user', userId: personIds.dewi, fullName: 'Dewi Lestari' },
        reason: null,
        reasonCode: null,
        metadata: null,
        actedAt: minutesAgo(60 * 50),
      },
    ],
    can: { approve: false, reject: false, withdraw: false, reassign: false },
  }
}
