import type {
  LoginMfaRequired,
  MfaVerifyRequest,
  MfaVerifyResponse,
} from '../../src/api/generated/model'
import { type MockApi, type MockResponse, problemResponse } from './api'

/** The code the mock authenticator shows (OPS-05). Any other 6 digits are wrong. */
export const MOCK_TOTP_CODE = '246810'

/** Ten recovery codes, as the API shows them. */
export function mockRecoveryCodes(prefix = 'K'): string[] {
  return Array.from({ length: 10 }, (_, index) => `${prefix}${index}AB2-CD${index}EF`)
}

/** The second factor of an account that signs in with 2FA in this test. */
export interface MockMfaLogin {
  /** Unused recovery codes; a used one is removed. */
  recoveryCodes: string[]
}

const CHALLENGE_ATTEMPTS = 5

function normalize(code: string): string {
  return code.toUpperCase().replace(/[\s-]/g, '')
}

/**
 * The 2FA sign-in step (OPS-05). An account signs in with a second factor only when the test adds
 * it to `api.mfaLogins`: the default personas model admins whose sessions already passed 2FA, so
 * every other spec signs in with the password alone, as before. `api.mfaLocked` answers the lock.
 */
export function registerMfaLogin(api: MockApi): void {
  api.on('POST', '/api/v1/auth/mfa/verify', ({ body }) => {
    const challenge = api.mfaChallenge
    if (!challenge) return problemResponse(401, 'MFA_CHALLENGE_INVALID')
    if (api.mfaLocked) return problemResponse(429, 'TOO_MANY_ATTEMPTS', { 'Retry-After': '900' })
    const login = api.mfaLogins.get(challenge.email)
    const account = api.accounts[challenge.email]
    if (!login || !account) return problemResponse(401, 'MFA_CHALLENGE_INVALID')
    const input = body as MfaVerifyRequest
    let remaining: number | null = null
    if ('code' in input) {
      if (input.code !== MOCK_TOTP_CODE) return wrongCode(api)
    } else {
      const index = login.recoveryCodes.findIndex(
        (code) => normalize(code) === normalize(input.recoveryCode),
      )
      if (index === -1) return wrongCode(api)
      login.recoveryCodes.splice(index, 1)
      remaining = login.recoveryCodes.length
    }
    api.mfaChallenge = null
    api.me = account
    return {
      json: {
        status: 'signed_in',
        user: account.user,
        recoveryCodesRemaining: remaining,
      } satisfies MfaVerifyResponse,
    }
  })
}

function wrongCode(api: MockApi): MockResponse {
  const challenge = api.mfaChallenge
  if (!challenge) return problemResponse(401, 'MFA_CHALLENGE_INVALID')
  challenge.attempts += 1
  const attemptsLeft = CHALLENGE_ATTEMPTS - challenge.attempts
  if (attemptsLeft <= 0) {
    api.mfaChallenge = null
    return problemResponse(401, 'MFA_CHALLENGE_INVALID')
  }
  const response = problemResponse(401, 'MFA_CODE_INVALID')
  return { ...response, json: { ...(response.json as object), attemptsLeft } }
}

/** The password step's answer for an account with 2FA: a challenge instead of a session. */
export function startMfaChallenge(api: MockApi, email: string): MockResponse | undefined {
  const login = api.mfaLogins.get(email)
  if (!login) return undefined
  api.mfaChallenge = { email, attempts: 0 }
  return {
    json: {
      status: 'mfa_required',
      methods: login.recoveryCodes.length > 0 ? ['totp', 'recovery_code'] : ['totp'],
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
    } satisfies LoginMfaRequired,
  }
}
