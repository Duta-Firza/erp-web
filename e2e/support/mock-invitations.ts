import type {
  ActivationCheck,
  ActivationCheckRequest,
  ActivationRequest,
  ActivationResponse,
  Employee,
  Invitation,
  InvitationList,
  MeResponse,
  SendInvitationsRequest,
  SendInvitationsResponse,
  SkippedInvitation,
} from '../../src/api/generated/model'
import { ids } from '../../src/test/fixtures'
import { employeeFixtures } from '../../src/test/fixtures/employees'
import type { MockApi } from './api'
import { problemResponse } from './api'
import { policyProblem } from './mock-account'

const DAY_MS = 24 * 60 * 60 * 1000

/** An activation link the mock "emailed", and what it opens. */
export interface ActivationToken {
  invitationId: string
  companyId: string
}

let invitationCount = 0

/** A fresh UUID-shaped ID for a new invitation. */
function newInvitationId(): string {
  invitationCount += 1
  return `01938000-0000-7000-9000-${String(invitationCount).padStart(12, '0')}`
}

/** The employee summary of an invitation, as the API puts it on `accountStatus` rows. */
function summaryOf(invitation: Invitation) {
  return {
    id: invitation.id,
    status: invitation.status,
    sentAt: invitation.sentAt,
    expiresAt: invitation.expiresAt,
  }
}

/**
 * Invitations and activation (IAM-03): send (with sent, notified and skipped), resend, revoke, the
 * public token check and activation. Activation links are "emailed" to `api.outbox`; activating
 * signs the person in (`api.me`) with a membership in the inviting company.
 */
export function registerInvitations(api: MockApi): void {
  let sequence = 0
  const employeesOf = (companyId: string) => api.employees.get(companyId) ?? []
  const listOf = (companyId: string) => api.invitations.get(companyId) ?? []
  const findInvitation = (companyId: string, id: string | undefined) =>
    listOf(companyId).find((invitation) => invitation.id === id)
  const employeeOf = (companyId: string, userId: string) =>
    employeesOf(companyId).find(
      (employee) => employee.person.id === userId && employee.status === 'active',
    )
  /** A new activation link for the invitation, valid for 7 days. */
  const issueLink = (companyId: string, invitation: Invitation) => {
    for (const [token, entry] of api.activationTokens) {
      if (entry.invitationId === invitation.id) api.activationTokens.delete(token)
    }
    sequence += 1
    const token = `activate-token-${sequence}`
    api.activationTokens.set(token, { invitationId: invitation.id, companyId })
    api.outbox.push({
      to: invitation.email,
      template: 'invitation_activate',
      link: `/activate#token=${token}`,
    })
  }
  const show = (employee: Employee, invitation: Invitation) => {
    employee.invitation = summaryOf(invitation)
    employee.accountStatus =
      invitation.status === 'sent'
        ? 'invited'
        : invitation.status === 'expired'
          ? 'expired'
          : invitation.status === 'accepted'
            ? 'active'
            : employee.accountStatus === 'active'
              ? 'active'
              : 'not_invited'
  }

  // A pending invitation to DFT behind `e2e-activation-token`, for the route checks of /activate.
  const demo: Invitation = {
    id: newInvitationId(),
    userId: '01938000-0000-7000-8000-000000001199',
    email: 'tamu@example.test',
    fullName: 'Tamu Undangan',
    status: 'sent',
    sentAt: '2026-12-01T03:00:00Z',
    expiresAt: '2099-12-08T03:00:00Z',
    acceptedAt: null,
    revokedAt: null,
    invitedBy: null,
  }
  api.invitations.set(ids.dft, [demo])
  api.activationTokens.set('e2e-activation-token', { invitationId: demo.id, companyId: ids.dft })

  api.on('POST', '/api/v1/invitations', (request) =>
    api.requireTenant(request, 'iam.invitation.manage', (companyId) => {
      const { userIds } = request.body as SendInvitationsRequest
      const result: SendInvitationsResponse = { sent: 0, notified: 0, skipped: [] }
      const now = new Date()
      for (const userId of new Set(userIds)) {
        const employee = employeeOf(companyId, userId)
        const skip = (reason: SkippedInvitation['reason']) =>
          result.skipped.push({ userId, reason })
        if (!employee) {
          skip('not_member')
          continue
        }
        if (employee.accountStatus === 'disabled') {
          skip('account_disabled')
          continue
        }
        if (employee.accountStatus === 'invited') {
          skip('already_invited')
          continue
        }
        const hasPassword = employee.accountStatus === 'active'
        const invitation: Invitation = {
          id: newInvitationId(),
          userId,
          email: employee.person.email,
          fullName: employee.person.fullName,
          status: hasPassword ? 'notified' : 'sent',
          sentAt: now.toISOString(),
          expiresAt: hasPassword ? null : new Date(now.getTime() + 7 * DAY_MS).toISOString(),
          acceptedAt: null,
          revokedAt: null,
          invitedBy: api.me?.user.id ?? null,
        }
        api.invitations.set(companyId, [invitation, ...listOf(companyId)])
        if (hasPassword) {
          result.notified += 1
          api.outbox.push({ to: invitation.email, template: 'invitation_added' })
        } else {
          result.sent += 1
          issueLink(companyId, invitation)
          show(employee, invitation)
        }
      }
      return { json: result }
    }),
  )
  api.on('GET', '/api/v1/invitations', (request) =>
    api.requireTenant(request, 'iam.invitation.manage', (companyId) => {
      const status = request.url.searchParams.get('status')
      const userId = request.url.searchParams.get('userId')
      const data = listOf(companyId).filter(
        (invitation) =>
          (!status || invitation.status === status) && (!userId || invitation.userId === userId),
      )
      return { json: { data, nextCursor: null } satisfies InvitationList }
    }),
  )
  api.on('POST', '/api/v1/invitations/:id/resend', (request) =>
    api.requireTenant(request, 'iam.invitation.manage', (companyId) => {
      const invitation = findInvitation(companyId, request.params.id)
      if (!invitation) return problemResponse(404, 'NOT_FOUND')
      if (invitation.status !== 'sent' && invitation.status !== 'expired') {
        return problemResponse(409, 'INVITATION_NOT_PENDING')
      }
      const now = new Date()
      Object.assign(invitation, {
        status: 'sent',
        sentAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + 7 * DAY_MS).toISOString(),
      })
      issueLink(companyId, invitation)
      const employee = employeeOf(companyId, invitation.userId)
      if (employee) show(employee, invitation)
      return { json: invitation satisfies Invitation }
    }),
  )
  api.on('POST', '/api/v1/invitations/:id/revoke', (request) =>
    api.requireTenant(request, 'iam.invitation.manage', (companyId) => {
      const invitation = findInvitation(companyId, request.params.id)
      if (!invitation) return problemResponse(404, 'NOT_FOUND')
      if (invitation.status !== 'sent') return problemResponse(409, 'INVITATION_NOT_PENDING')
      Object.assign(invitation, { status: 'revoked', revokedAt: new Date().toISOString() })
      for (const [token, entry] of api.activationTokens) {
        if (entry.invitationId === invitation.id) api.activationTokens.delete(token)
      }
      const employee = employeeOf(companyId, invitation.userId)
      if (employee) show(employee, invitation)
      return { json: invitation satisfies Invitation }
    }),
  )

  /** The pending invitation behind a token, or undefined (unknown, used, revoked, expired). */
  const pending = (token: string) => {
    const entry = api.activationTokens.get(token)
    const invitation = entry && findInvitation(entry.companyId, entry.invitationId)
    if (!entry || invitation?.status !== 'sent') return undefined
    const company = api.companies.find((candidate) => candidate.id === entry.companyId)
    return company ? { invitation, company } : undefined
  }
  api.on('POST', '/api/v1/auth/activation/check', ({ body }) => {
    const found = pending((body as ActivationCheckRequest).token)
    if (!found) return problemResponse(422, 'TOKEN_INVALID')
    return {
      json: {
        email: found.invitation.email,
        companyName: found.company.displayName,
      } satisfies ActivationCheck,
    }
  })
  api.on('POST', '/api/v1/auth/activation', ({ body }) => {
    const { token, password } = body as ActivationRequest
    const found = pending(token)
    if (!found) return problemResponse(422, 'TOKEN_INVALID')
    const { invitation, company } = found
    const problem = policyProblem(password, invitation.email, 'password')
    if (problem) return problem
    api.activationTokens.delete(token)
    Object.assign(invitation, { status: 'accepted', acceptedAt: new Date().toISOString() })
    const employee = employeeOf(company.id, invitation.userId)
    if (employee) show(employee, invitation)
    api.passwords[invitation.email] = password
    const account: MeResponse = api.accounts[invitation.email] ?? {
      user: {
        id: invitation.userId,
        email: invitation.email,
        fullName: invitation.fullName,
        locale: 'id',
        avatarUrl: null,
        phone: null,
        showPhoneInDirectory: false,
      },
      defaultCompanyId: null,
      mfa: { enabled: false, required: false, setupRequired: false },
      groupRoles: [],
      groupPermissions: [],
      companies: [],
    }
    if (!account.companies.some((membership) => membership.id === company.id)) {
      account.companies.push({
        id: company.id,
        code: company.code,
        displayName: company.displayName,
        brandColor: company.brandColor,
        logoUrl: company.logoUrl,
        status: company.status,
        roles: [],
        permissions: [],
        canApprove: false,
      })
    }
    api.accounts[invitation.email] = account
    api.me = account
    return {
      json: {
        user: account.user,
        company: { id: company.id, code: company.code },
      } satisfies ActivationResponse,
    }
  })
}

/**
 * Three DF employees for the invitation tests: Budi (never invited), Eka (invited, link
 * `eka-token`) and Fajar (the invitation expired).
 */
export function addInvitees(api: MockApi): void {
  const [template] = employeeFixtures().get(ids.df) ?? []
  if (!template) return
  const person = (key: string, fullName: string) => ({
    id: `01938000-0000-7000-8000-00000000${key}`,
    email: `${fullName.split(' ')[0]?.toLowerCase()}@example.test`,
    fullName,
    phone: null,
    avatarUrl: null,
    accountStatus: 'active' as const,
  })
  const base = (key: string, no: string, fullName: string): Employee => ({
    ...template,
    id: `01938000-0000-7000-8000-0000000041${key}`,
    employeeNo: no,
    person: person(`11${key}`, fullName),
    personDataEditable: true,
    managerEmployeeId: null,
    manager: null,
    positions: [],
    accountStatus: 'not_invited',
    invitation: null,
  })
  const budi = base('01', 'DF-010', 'Budi Santoso')
  const eka = base('02', 'DF-011', 'Eka Putri')
  const fajar = base('03', 'DF-012', 'Fajar Nugroho')
  const invitation = (employee: Employee, status: 'sent' | 'expired', sentAt: string) => ({
    id: `01938000-0000-7000-8000-0000000042${employee.id.slice(-2)}`,
    userId: employee.person.id,
    email: employee.person.email,
    fullName: employee.person.fullName,
    status,
    sentAt,
    expiresAt: new Date(new Date(sentAt).getTime() + 7 * DAY_MS).toISOString(),
    acceptedAt: null,
    revokedAt: null,
    invitedBy: null,
  })
  const ekaInvitation: Invitation = invitation(eka, 'sent', new Date().toISOString())
  const fajarInvitation: Invitation = invitation(fajar, 'expired', '2026-11-20T03:00:00Z')
  eka.accountStatus = 'invited'
  eka.invitation = summaryOf(ekaInvitation)
  fajar.accountStatus = 'expired'
  fajar.invitation = summaryOf(fajarInvitation)
  api.employees.set(ids.df, [...(api.employees.get(ids.df) ?? []), budi, eka, fajar])
  api.invitations.set(ids.df, [
    ekaInvitation,
    fajarInvitation,
    ...(api.invitations.get(ids.df) ?? []),
  ])
  api.activationTokens.set('eka-token', { invitationId: ekaInvitation.id, companyId: ids.df })
}
