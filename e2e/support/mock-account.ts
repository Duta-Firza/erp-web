import type {
  ChangePasswordRequest,
  Employee,
  MeUser,
  MyCompany,
  MyCompanyList,
  MyEmploymentSummary,
  PasswordResetConfirmRequest,
  PasswordResetRequest,
  SetDefaultCompanyRequest,
  UpdateMeRequest,
} from '../../src/api/generated/model'
import { problem } from '../../src/test/fixtures'
import { MOCK_PASSWORD, type MockApi, type MockResponse, problemResponse } from './api'
import { fieldProblem } from './mock-work-locations'

/** A message the mock API "sent" by email, with the link it contained. */
export interface MockEmail {
  to: string
  template: 'password_reset' | 'invitation_activate' | 'invitation_added'
  /** The app link in the email, for example `/reset-password#token=…`. */
  link?: string
}

/** `422 PASSWORD_POLICY_VIOLATED` with the problem as the field error's code, as the API sends it. */
function policyViolation(code: string, path: string): MockResponse {
  return {
    status: 422,
    json: {
      ...problem(422, 'PASSWORD_POLICY_VIOLATED'),
      errors: [{ path, code, message: code }],
    },
  }
}

/** The policy checks the mock makes; a short common-password list stands in for the API's. */
export function policyProblem(
  password: string,
  email: string,
  path = 'newPassword',
): MockResponse | undefined {
  if (Array.from(password).length < 10) return policyViolation('too_short', path)
  if (password.trim().toLowerCase() === email) return policyViolation('same_as_email', path)
  if (['password123', 'qwertyuiop'].includes(password.toLowerCase())) {
    return policyViolation('too_common', path)
  }
  return undefined
}

/** Phones as the API stores them (PPL-01): E.164, `08…` becomes `+628…`; `undefined` if invalid. */
export function normalizePhone(value: string): string | undefined {
  const digits = value.replace(/[\s()-]/g, '')
  if (!/^\+?[0-9]{6,15}$/.test(digits)) return undefined
  if (digits.startsWith('+')) return digits
  if (digits.startsWith('0')) return `+62${digits.slice(1)}`
  return `+${digits}`
}

/**
 * Own profile (PPL-05): `PATCH /me` with the PPL-01 name and phone rules and the avatar check. The
 * new person data shows wherever the mock shows the person: `/me`, the account and employee records.
 */
function registerProfile(api: MockApi): void {
  /** A zod issue on one field, as the API reports it (`VALIDATION_FAILED`). */
  const invalid = (path: string, code: string): MockResponse => ({
    status: 422,
    json: { ...problem(422, 'VALIDATION_FAILED'), errors: [{ path, code, message: code }] },
  })
  const usedAvatars = new Set<string>()
  api.on('PATCH', '/api/v1/me', ({ body }) => {
    if (!api.me) return problemResponse(401, 'UNAUTHENTICATED')
    const input = body as UpdateMeRequest
    if (Object.keys(input).length === 0) return problemResponse(422, 'VALIDATION_FAILED')
    const user: MeUser = { ...api.me.user }
    if (input.fullName !== undefined) {
      const name = input.fullName.trim()
      if (name.length < 2 || name.length > 120) return invalid('fullName', 'too_small')
      user.fullName = name
    }
    if (input.phone !== undefined) {
      if (input.phone === null || input.phone.trim() === '') user.phone = null
      else {
        const phone = normalizePhone(input.phone)
        if (!phone) return invalid('phone', 'invalid_format')
        user.phone = phone
      }
    }
    if (input.locale !== undefined) user.locale = input.locale
    if (input.showPhoneInDirectory !== undefined) {
      user.showPhoneInDirectory = input.showPhoneInDirectory
    }
    if (input.avatarFileId === null) user.avatarUrl = null
    else if (input.avatarFileId !== undefined) {
      const file = api.files.get(input.avatarFileId)
      if (file?.purpose !== 'avatar' || usedAvatars.has(input.avatarFileId)) {
        return fieldProblem('FILE_NOT_FOUND', 'avatarFileId')
      }
      usedAvatars.add(input.avatarFileId)
      user.avatarUrl = file.url
    }
    // A copy: `me` may be a shared fixture.
    api.me = { ...api.me, user }
    api.accounts[user.email] = api.me
    for (const list of api.employees.values()) {
      for (const employee of list) {
        if (employee.person.id !== user.id) continue
        employee.person = {
          ...employee.person,
          fullName: user.fullName,
          phone: user.phone,
          avatarUrl: user.avatarUrl,
        }
      }
    }
    return { json: user satisfies MeUser }
  })
}

function employmentSummary(employee: Employee): MyEmploymentSummary {
  const primary =
    employee.positions.find((held) => held.active && held.isPrimary) ?? employee.positions.at(-1)
  return {
    id: employee.id,
    employeeNo: employee.employeeNo,
    employmentType: employee.employmentType,
    status: employee.status,
    joinDate: employee.joinDate,
    endDate: employee.endDate,
    endReason: employee.endReason,
    department: employee.department,
    primaryPosition: primary?.position ?? null,
  }
}

/**
 * My companies (PPL-02): the companies of `/me`, each with the roles, the active employment and
 * the ended ones; the default company, which `/me` carries too.
 */
function registerMyCompanies(api: MockApi): void {
  api.on('GET', '/api/v1/me/companies', () => {
    const me = api.me
    if (!me) return problemResponse(401, 'UNAUTHENTICATED')
    const data = [...me.companies]
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((company): MyCompany => {
        const mine = (api.employees.get(company.id) ?? []).filter(
          (employee) => employee.person.id === me.user.id,
        )
        const active = mine.find((employee) => employee.status === 'active')
        return {
          company: {
            id: company.id,
            code: company.code,
            displayName: company.displayName,
            brandColor: company.brandColor,
            logoUrl: company.logoUrl,
          },
          roles: active ? [...company.roles, 'employee'] : company.roles,
          isDefault: me.defaultCompanyId === company.id,
          employment: active ? employmentSummary(active) : null,
          endedEmployments: mine
            .filter((employee) => employee.status === 'ended')
            .map(employmentSummary),
        }
      })
    return { json: { data } satisfies MyCompanyList }
  })
  api.on('PUT', '/api/v1/me/default-company', ({ body }) => {
    if (!api.me) return problemResponse(401, 'UNAUTHENTICATED')
    const { companyId } = body as SetDefaultCompanyRequest
    if (companyId && !api.me.companies.some((company) => company.id === companyId)) {
      return fieldProblem('COMPANY_NOT_AVAILABLE', 'companyId')
    }
    // A copy: `me` may be a shared fixture.
    api.me = { ...api.me, defaultCompanyId: companyId }
    api.accounts[api.me.user.email] = api.me
    return { status: 204 }
  })
}

/**
 * Own account (IAM-02): password reset request and confirm (public), and password change. Reset
 * tokens are "emailed" to `api.outbox`; a reset or change updates `api.passwords`, which the mock
 * login checks.
 */
export function registerAccount(api: MockApi): void {
  registerProfile(api)
  registerMyCompanies(api)
  let sequence = 0
  api.on('POST', '/api/v1/auth/password-reset/request', ({ body }) => {
    const email = (body as PasswordResetRequest).email.trim().toLowerCase()
    // Same answer whether or not the account exists; only existing accounts get an email.
    if (api.accounts[email]) {
      sequence += 1
      const token = `reset-token-${sequence}`
      api.resetTokens.set(token, email)
      api.outbox.push({
        to: email,
        template: 'password_reset',
        link: `/reset-password#token=${token}`,
      })
    }
    return { status: 202 }
  })
  api.on('POST', '/api/v1/auth/password-reset/confirm', ({ body }) => {
    const { token, newPassword } = body as PasswordResetConfirmRequest
    const email = api.resetTokens.get(token)
    if (!email) return problemResponse(422, 'TOKEN_INVALID')
    const problem = policyProblem(newPassword, email)
    if (problem) return problem
    api.resetTokens.delete(token)
    api.passwords[email] = newPassword
    // Every session of the user ends.
    if (api.me?.user.email === email) api.me = null
    return { status: 204 }
  })
  api.on('POST', '/api/v1/me/password', ({ body }) => {
    if (!api.me) return problemResponse(401, 'UNAUTHENTICATED')
    const { currentPassword, newPassword } = body as ChangePasswordRequest
    const email = api.me.user.email
    if (currentPassword !== (api.passwords[email] ?? MOCK_PASSWORD)) {
      return problemResponse(422, 'CURRENT_PASSWORD_INVALID')
    }
    const problem = policyProblem(newPassword, email)
    if (problem) return problem
    api.passwords[email] = newPassword
    return { status: 204 }
  })
}
