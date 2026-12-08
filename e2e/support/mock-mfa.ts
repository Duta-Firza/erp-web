import type {
  LoginMfaRequired,
  MfaConfirmRequest,
  MfaReauthRequest,
  MfaResetRequest,
  MfaSetup,
  MfaVerifyRequest,
  MfaVerifyResponse,
  MyMfa,
  RecoveryCodes,
} from '../../src/api/generated/model'
import { MOCK_PASSWORD, type MockApi, type MockResponse, problemResponse } from './api'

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

/** The signed-in user's own 2FA (OPS-05), kept per user ID once it changes in a test. */
export interface MockMyMfa {
  enabled: boolean
  enabledAt: string | null
  recoveryCodes: string[]
  /** A setup was started and not confirmed yet. */
  pending: boolean
  confirmAttempts: number
}

/** The manual key the mock setup shows, in groups of four. */
export const MOCK_TOTP_SECRET = 'JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP'

/** A small QR-like SVG as a data URL: the API draws the real one (ADR 0016). */
const QR_SVG = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21"><rect width="21" height="21" fill="#fff"/><path d="M1 1h7v7H1zM13 1h7v7h-7zM1 13h7v7H1zM10 10h2v2h-2z" fill="#000"/></svg>',
).toString('base64')}`

/**
 * The routes a session that must set up 2FA may still call (the API's setup allowlist); every
 * other one answers `403 MFA_SETUP_REQUIRED` while `/me` says `setupRequired`.
 */
const SETUP_ALLOWLIST = new Set([
  'GET /api/v1/me',
  'POST /api/v1/auth/logout',
  'GET /api/v1/me/mfa',
  'POST /api/v1/me/mfa/totp/setup',
  'POST /api/v1/me/mfa/totp/confirm',
  'GET /api/v1/branding',
  'GET /api/v1/client-config',
  'GET /api/health',
])

/** `403 MFA_SETUP_REQUIRED` for a restricted session outside the allowlist, like the API. */
export function mfaSetupGuard(
  api: MockApi,
  method: string,
  path: string,
): MockResponse | undefined {
  if (!api.me?.mfa.setupRequired) return undefined
  if (path.startsWith('/api/health') || SETUP_ALLOWLIST.has(`${method} ${path}`)) return undefined
  if (path.startsWith('/api/v1/auth/')) return undefined
  return problemResponse(403, 'MFA_SETUP_REQUIRED')
}

function myMfa(api: MockApi): MockMyMfa | undefined {
  const me = api.me
  if (!me) return undefined
  let state = api.myMfa.get(me.user.id)
  if (!state) {
    state = {
      enabled: me.mfa.enabled,
      enabledAt: me.mfa.enabled ? '2026-12-01T03:00:00Z' : null,
      recoveryCodes: me.mfa.enabled ? mockRecoveryCodes() : [],
      pending: false,
      confirmAttempts: 0,
    }
    api.myMfa.set(me.user.id, state)
  }
  return state
}

/** `CURRENT_PASSWORD_REQUIRED` / `_INVALID` when the session is not recent (`api.mfaReauthRequired`). */
function reauthProblem(api: MockApi, body: unknown): MockResponse | undefined {
  if (!api.mfaReauthRequired || !api.me) return undefined
  const { currentPassword } = (body ?? {}) as MfaReauthRequest
  if (!currentPassword) return problemResponse(422, 'CURRENT_PASSWORD_REQUIRED')
  const expected = api.passwords[api.me.user.email] ?? MOCK_PASSWORD
  if (currentPassword !== expected) return problemResponse(422, 'CURRENT_PASSWORD_INVALID')
  return undefined
}

/** Keeps `/me` and the group user list in step with a 2FA change of the signed-in user. */
function syncMe(api: MockApi, enabled: boolean): void {
  const me = api.me
  if (!me) return
  const mfa = { ...me.mfa, enabled, setupRequired: me.mfa.required && !enabled }
  api.me = { ...me, mfa }
  api.accounts[me.user.email] = api.me
  api.users = api.users.map((user) =>
    user.id === me.user.id
      ? { ...user, mfa: enabled ? 'enabled' : mfa.required ? 'required_missing' : 'off' }
      : user,
  )
}

/**
 * The 2FA settings (OPS-05): the user's own state, the setup with its QR code and recovery codes,
 * new codes, turning it off, and the Group Super Admin reset. `MOCK_TOTP_CODE` confirms a setup.
 */
export function registerMfaSettings(api: MockApi): void {
  api.on('GET', '/api/v1/me/mfa', () => {
    const me = api.me
    const state = myMfa(api)
    if (!me || !state) return problemResponse(401, 'UNAUTHENTICATED')
    return {
      json: {
        enabled: state.enabled,
        required: me.mfa.required,
        setupRequired: me.mfa.setupRequired,
        enforced: true,
        enabledAt: state.enabledAt,
        recoveryCodesRemaining: state.enabled ? state.recoveryCodes.length : null,
        reauthRequired: api.mfaReauthRequired,
      } satisfies MyMfa,
    }
  })
  api.on('POST', '/api/v1/me/mfa/totp/setup', ({ body }) => {
    const state = myMfa(api)
    if (!api.me || !state) return problemResponse(401, 'UNAUTHENTICATED')
    if (state.enabled) return problemResponse(409, 'MFA_ALREADY_ENABLED')
    const refused = reauthProblem(api, body)
    if (refused) return refused
    state.pending = true
    state.confirmAttempts = 0
    api.mfaSetupStarts += 1
    const secret = MOCK_TOTP_SECRET.replaceAll(' ', '')
    return {
      json: {
        secret: MOCK_TOTP_SECRET,
        otpauthUri: `otpauth://totp/BILO:${encodeURIComponent(api.me.user.email)}?secret=${secret}&issuer=BILO&algorithm=SHA1&digits=6&period=30`,
        qrCodeSvg: QR_SVG,
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      } satisfies MfaSetup,
    }
  })
  api.on('POST', '/api/v1/me/mfa/totp/confirm', ({ body }) => {
    const state = myMfa(api)
    if (!api.me || !state) return problemResponse(401, 'UNAUTHENTICATED')
    if (state.enabled) return problemResponse(409, 'MFA_ALREADY_ENABLED')
    if (!state.pending) return problemResponse(409, 'MFA_SETUP_NOT_STARTED')
    if ((body as MfaConfirmRequest).code !== MOCK_TOTP_CODE) {
      state.confirmAttempts += 1
      if (state.confirmAttempts >= CHALLENGE_ATTEMPTS) {
        state.pending = false
        return problemResponse(409, 'MFA_SETUP_NOT_STARTED')
      }
      const response = problemResponse(422, 'MFA_CODE_INVALID')
      return {
        ...response,
        json: {
          ...(response.json as object),
          attemptsLeft: CHALLENGE_ATTEMPTS - state.confirmAttempts,
        },
      }
    }
    state.pending = false
    state.enabled = true
    state.enabledAt = new Date().toISOString()
    state.recoveryCodes = mockRecoveryCodes('N')
    syncMe(api, true)
    return { json: { recoveryCodes: [...state.recoveryCodes] } satisfies RecoveryCodes }
  })
  api.on('POST', '/api/v1/me/mfa/recovery-codes', ({ body }) => {
    const state = myMfa(api)
    if (!api.me || !state) return problemResponse(401, 'UNAUTHENTICATED')
    if (!state.enabled) return problemResponse(409, 'MFA_NOT_ENABLED')
    const refused = reauthProblem(api, body)
    if (refused) return refused
    state.recoveryCodes = mockRecoveryCodes('R')
    return { json: { recoveryCodes: [...state.recoveryCodes] } satisfies RecoveryCodes }
  })
  api.on('POST', '/api/v1/me/mfa/disable', ({ body }) => {
    const state = myMfa(api)
    if (!api.me || !state) return problemResponse(401, 'UNAUTHENTICATED')
    if (!state.enabled) return problemResponse(409, 'MFA_NOT_ENABLED')
    if (api.me.mfa.required) return problemResponse(409, 'MFA_REQUIRED_FOR_ROLE')
    const refused = reauthProblem(api, body)
    if (refused) return refused
    state.enabled = false
    state.enabledAt = null
    state.recoveryCodes = []
    syncMe(api, false)
    return { status: 204 }
  })
  api.on('POST', '/api/v1/group/users/:id/mfa/reset', ({ params, body }) =>
    api.requireGroup('iam.user_mfa.reset', () => {
      const user = api.users.find((candidate) => candidate.id === params.id)
      if (!user) return problemResponse(404, 'NOT_FOUND')
      if (user.id === api.me?.user.id) return problemResponse(422, 'CANNOT_RESET_OWN_MFA')
      if (user.mfa !== 'enabled') return problemResponse(409, 'MFA_NOT_ENABLED')
      const reason = ((body as MfaResetRequest).reason ?? '').trim()
      if (reason.length < 5 || reason.length > 500) {
        return problemResponse(422, 'VALIDATION_FAILED')
      }
      const required =
        api.groupAdmins.some((admin) => admin.user.id === user.id) ||
        Boolean(api.accounts[user.email]?.mfa.required)
      api.users = api.users.map((candidate) =>
        candidate.id === user.id
          ? { ...candidate, mfa: required ? 'required_missing' : 'off' }
          : candidate,
      )
      // Every session of the user ends (`mfa_reset`).
      api.userSessions.set(user.id, [])
      api.mfaResets.push({ userId: user.id, reason })
      return { status: 204 }
    }),
  )
}
