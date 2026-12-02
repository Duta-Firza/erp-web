import type {
  ChangePasswordRequest,
  PasswordResetConfirmRequest,
  PasswordResetRequest,
} from '../../src/api/generated/model'
import { problem } from '../../src/test/fixtures'
import { MOCK_PASSWORD, type MockApi, type MockResponse, problemResponse } from './api'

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

/**
 * Own account (IAM-02): password reset request and confirm (public), and password change. Reset
 * tokens are "emailed" to `api.outbox`; a reset or change updates `api.passwords`, which the mock
 * login checks.
 */
export function registerAccount(api: MockApi): void {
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
