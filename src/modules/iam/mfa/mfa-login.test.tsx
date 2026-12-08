import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type {
  LoginResponse,
  MeResponse,
  MfaLoginMethod,
  MfaVerifyRequest,
  MfaVerifyResponse,
} from '@/api/generated/model'
import { meFixtures, problem } from '@/test/fixtures'
import { problemResponse } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

const CODE = '246810'
const RECOVERY = 'ABCDE-FGHJK'

/** A session-aware API with 2FA on the account: the password step, then the second factor. */
function mfaApi({
  recoveryLeft = 7,
  methods = ['totp', 'recovery_code'],
}: {
  recoveryLeft?: number
  methods?: MfaLoginMethod[]
} = {}) {
  const state = {
    signedIn: false,
    challenge: false,
    attempts: 0,
    verifications: [] as MfaVerifyRequest[],
  }
  server.use(
    http.get('/api/v1/me', () =>
      state.signedIn
        ? HttpResponse.json<MeResponse>(meFixtures.superAdmin)
        : problemResponse(401, 'UNAUTHENTICATED'),
    ),
    http.post('/api/v1/auth/login', () => {
      state.challenge = true
      state.attempts = 0
      return HttpResponse.json<LoginResponse>({
        status: 'mfa_required',
        methods: [...methods],
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
      })
    }),
    http.post('/api/v1/auth/mfa/verify', async ({ request }) => {
      const body = (await request.json()) as MfaVerifyRequest
      state.verifications.push(body)
      if (!state.challenge) return problemResponse(401, 'MFA_CHALLENGE_INVALID')
      const ok = 'code' in body ? body.code === CODE : body.recoveryCode === RECOVERY
      if (!ok) {
        state.attempts += 1
        if (state.attempts >= 5) {
          state.challenge = false
          return problemResponse(401, 'MFA_CHALLENGE_INVALID')
        }
        return HttpResponse.json(
          { ...problem(401, 'MFA_CODE_INVALID'), attemptsLeft: 5 - state.attempts },
          { status: 401, headers: { 'Content-Type': 'application/problem+json' } },
        )
      }
      state.signedIn = true
      state.challenge = false
      return HttpResponse.json<MfaVerifyResponse>({
        status: 'signed_in',
        user: meFixtures.superAdmin.user,
        recoveryCodesRemaining: 'code' in body ? null : recoveryLeft,
      })
    }),
  )
  return state
}

async function passwordStep() {
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText(/^Email/), 'admin@example.test')
  await user.type(screen.getByLabelText(/^Kata sandi/), 'rahasia-123')
  await user.click(screen.getByRole('button', { name: 'Masuk' }))
  await screen.findByRole('heading', { level: 1, name: 'Verifikasi dua langkah' })
  return user
}

describe('sign-in with two-factor authentication (OPS-05)', () => {
  it('asks for the code after the password and sends it at six digits', async () => {
    const state = mfaApi()
    const { router } = renderRoute('/login?redirect=%2Fdf%2Fattendance')
    const user = await passwordStep()

    expect(screen.getByText('Masukkan kode 6 digit dari aplikasi autentikatormu.')).toBeVisible()
    const field = screen.getByLabelText(/^Kode verifikasi/)
    expect(field).toHaveFocus()
    expect(field).toHaveAttribute('inputmode', 'numeric')
    expect(field).toHaveAttribute('autocomplete', 'one-time-code')
    // Pasted with a space: the digits are kept, and the sixth one sends the form.
    await user.type(field, '246 810')

    await waitFor(() => expect(router.state.location.pathname).toBe('/df/attendance'))
    expect(state.verifications).toEqual([{ code: CODE }])
  })

  it('says how many attempts are left, and ends the challenge after five', async () => {
    mfaApi()
    renderRoute('/login')
    const user = await passwordStep()

    await user.type(screen.getByLabelText(/^Kode verifikasi/), '111111')
    expect(await screen.findByText('Kodenya belum cocok. Sisa 4 percobaan.')).toBeVisible()
    expect(screen.getByLabelText(/^Kode verifikasi/)).toHaveValue('')

    for (const attempt of ['222222', '333333', '444444', '555555']) {
      await user.type(screen.getByLabelText(/^Kode verifikasi/), attempt)
      await waitFor(() => expect(screen.getByLabelText(/^Kode verifikasi|^Email/)).toBeVisible())
    }
    expect(await screen.findByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
    expect(
      screen.getByText('Waktu verifikasi habis. Masukkan kata sandimu lagi, ya.'),
    ).toBeVisible()
    // The email is kept, the password is not.
    expect(screen.getByLabelText(/^Email/)).toHaveValue('admin@example.test')
    expect(screen.getByLabelText(/^Kata sandi/)).toHaveValue('')
  })

  it('signs in with a recovery code and suggests new codes when few are left', async () => {
    const state = mfaApi({ recoveryLeft: 2 })
    renderRoute('/login')
    const user = await passwordStep()

    await user.click(screen.getByRole('button', { name: 'Pakai kode pemulihan' }))
    expect(screen.getByText('Masukkan salah satu kode pemulihan yang kamu simpan.')).toBeVisible()
    await user.type(screen.getByLabelText(/^Kode pemulihan/), RECOVERY)
    await user.click(screen.getByRole('button', { name: 'Verifikasi' }))

    expect(await screen.findByText('Kode pemulihan sudah terpakai. Sisa 2 kode.')).toBeVisible()
    expect(
      screen.getByText('Kode pemulihanmu tinggal sedikit. Buat ulang sekarang, ya.'),
    ).toBeVisible()
    expect(state.verifications).toEqual([{ recoveryCode: RECOVERY }])
  })

  it('offers no recovery code when none is left', async () => {
    mfaApi({ methods: ['totp'] })
    renderRoute('/login')
    await passwordStep()
    expect(screen.queryByRole('button', { name: 'Pakai kode pemulihan' })).toBeNull()
  })

  it('shows the lock with its minutes, and goes back to the password', async () => {
    mfaApi()
    server.use(
      http.post('/api/v1/auth/mfa/verify', () =>
        problemResponse(429, 'TOO_MANY_ATTEMPTS', { 'Retry-After': '840' }),
      ),
    )
    renderRoute('/login')
    const user = await passwordStep()

    await user.type(screen.getByLabelText(/^Kode verifikasi/), '123456')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Terlalu banyak percobaan. Coba lagi dalam 14 menit, ya.',
    )
    await user.click(screen.getByRole('button', { name: 'Kembali' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
    expect(screen.getByLabelText(/^Email/)).toHaveValue('admin@example.test')
  })
})
