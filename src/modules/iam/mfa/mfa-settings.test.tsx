import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type {
  GroupUserDetail,
  MeResponse,
  MfaConfirmRequest,
  MfaReauthRequest,
  MfaResetRequest,
  MfaSetup,
  MyMfa,
  RecoveryCodes,
} from '@/api/generated/model'
import { meFixtures, problem } from '@/test/fixtures'
import { problemResponse, signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

const CODE = '246810'
const CODES = Array.from({ length: 10 }, (_, index) => `AAAA${index}-BBBB${index}`)

const restricted: MeResponse = {
  ...meFixtures.superAdmin,
  mfa: { enabled: false, required: true, setupRequired: true },
}

function myMfa(overrides: Partial<MyMfa> = {}): MyMfa {
  return {
    enabled: false,
    required: false,
    setupRequired: false,
    enforced: true,
    enabledAt: null,
    recoveryCodesRemaining: null,
    reauthRequired: false,
    ...overrides,
  }
}

/** The setup endpoints: a password check when `reauth`, and `CODE` confirms. */
function setupApi({ me = restricted, reauth = false } = {}) {
  const state = { me, starts: [] as MfaReauthRequest[], confirms: [] as string[] }
  server.use(
    http.get('/api/v1/me', () => HttpResponse.json<MeResponse>(state.me)),
    http.get('/api/v1/me/mfa', () =>
      HttpResponse.json<MyMfa>(
        myMfa({
          required: true,
          setupRequired: state.me.mfa.setupRequired,
          reauthRequired: reauth,
        }),
      ),
    ),
    http.post('/api/v1/me/mfa/totp/setup', async ({ request }) => {
      const body = (await request.json()) as MfaReauthRequest
      state.starts.push(body)
      if (reauth && !body.currentPassword) return problemResponse(422, 'CURRENT_PASSWORD_REQUIRED')
      if (reauth && body.currentPassword !== 'rahasia-123') {
        return problemResponse(422, 'CURRENT_PASSWORD_INVALID')
      }
      return HttpResponse.json<MfaSetup>({
        secret: 'JBSW Y3DP EHPK 3PXP',
        otpauthUri: 'otpauth://totp/BILO:admin%40example.test?secret=JBSWY3DPEHPK3PXP&issuer=BILO',
        qrCodeSvg: 'data:image/svg+xml;base64,PHN2Zy8+',
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
      })
    }),
    http.post('/api/v1/me/mfa/totp/confirm', async ({ request }) => {
      const { code } = (await request.json()) as MfaConfirmRequest
      state.confirms.push(code)
      if (code !== CODE) {
        return HttpResponse.json(
          { ...problem(422, 'MFA_CODE_INVALID'), attemptsLeft: 4 },
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
        )
      }
      state.me = { ...state.me, mfa: { enabled: true, required: true, setupRequired: false } }
      return HttpResponse.json<RecoveryCodes>({ recoveryCodes: CODES })
    }),
  )
  return state
}

describe('forced two-factor setup (OPS-05)', () => {
  it('sends an account that must set up 2FA to the setup page, keeping the target', async () => {
    setupApi()
    const { router } = renderRoute('/df/attendance')

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Amankan akunmu dengan verifikasi dua langkah',
      }),
    ).toBeVisible()
    expect(router.state.location.pathname).toBe('/two-factor-setup')
    expect(router.state.location.search).toEqual({ redirect: '/df/attendance' })
    expect(screen.getByRole('button', { name: 'Keluar' })).toBeVisible()
  })

  it('goes from the password through the QR code and the code to the recovery codes', async () => {
    const state = setupApi({ reauth: true })
    const user = userEvent.setup()
    const { router } = renderRoute('/two-factor-setup?redirect=%2Fdf%2Fattendance')

    // 1. The app, with the password first (the sign-in is not recent).
    expect(await screen.findByText(/Google Authenticator, Microsoft Authenticator/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Lanjut' }))
    expect(await screen.findByText('Masukkan kata sandimu dulu, ya.')).toBeVisible()
    await user.type(screen.getByLabelText(/^Kata sandi saat ini/), 'salah')
    await user.click(screen.getByRole('button', { name: 'Lanjut' }))
    expect(await screen.findByText('Kata sandi saat ini salah.')).toBeVisible()
    await user.type(screen.getByLabelText(/^Kata sandi saat ini/), 'rahasia-123')
    await user.click(screen.getByRole('button', { name: 'Lanjut' }))

    // 2. The QR code from the API and the manual key.
    expect(
      await screen.findByRole('img', { name: 'Kode QR untuk aplikasi autentikator' }),
    ).toHaveAttribute('src', 'data:image/svg+xml;base64,PHN2Zy8+')
    expect(screen.getByText('JBSW Y3DP EHPK 3PXP')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Buka di aplikasi autentikator' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^otpauth:\/\/totp\//),
    )
    // The empty password was caught before any request.
    expect(state.starts).toEqual([{ currentPassword: 'salah' }, { currentPassword: 'rahasia-123' }])
    await user.click(screen.getByRole('button', { name: 'Lanjut' }))

    // 3. A wrong code, then the right one, sent at six digits.
    await user.type(screen.getByLabelText(/^Kode verifikasi/), '111111')
    expect(
      await screen.findByText('Kodenya belum cocok. Pakai kode terbaru dari aplikasimu, ya.'),
    ).toBeVisible()
    await user.type(screen.getByLabelText(/^Kode verifikasi/), CODE)

    // 4. Ten codes, shown once, and the tick before finishing.
    const list = await screen.findByRole('list', { name: 'Kode pemulihan' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(10)
    expect(screen.getByRole('button', { name: 'Salin' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Unduh (.txt)' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Selesai' }))
    expect(screen.getByText('Centang dulu kalau kamu sudah menyimpan kodenya, ya.')).toBeVisible()
    await user.click(screen.getByRole('checkbox', { name: 'Saya sudah menyimpan kode ini' }))
    await user.click(screen.getByRole('button', { name: 'Selesai' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/df/attendance'))
    expect(await screen.findByText('Sip! Verifikasi dua langkah sudah aktif.')).toBeVisible()
  })

  it('opens the setup when any request answers MFA_SETUP_REQUIRED', async () => {
    let restrictedNow = false
    server.use(
      http.get('/api/v1/me', () =>
        HttpResponse.json<MeResponse>(restrictedNow ? restricted : meFixtures.superAdmin),
      ),
      http.get('/api/v1/me/mfa', () => HttpResponse.json<MyMfa>(myMfa({ setupRequired: true }))),
      http.get('/api/v1/group/settings', () => {
        // A role was granted meanwhile: the session is restricted from now on.
        restrictedNow = true
        return problemResponse(403, 'MFA_SETUP_REQUIRED')
      }),
    )
    const { router } = renderRoute('/group/settings')

    await waitFor(() => expect(router.state.location.pathname).toBe('/two-factor-setup'))
    expect(router.state.location.search).toEqual({ redirect: '/group/settings' })
  })
})

describe('Keamanan (OPS-05)', () => {
  function securityApi(mfa: MyMfa) {
    const state = { mfa, regenerated: [] as MfaReauthRequest[], disabled: [] as MfaReauthRequest[] }
    server.use(
      http.get('/api/v1/me/mfa', () => HttpResponse.json<MyMfa>(state.mfa)),
      http.post('/api/v1/me/mfa/recovery-codes', async ({ request }) => {
        const body = (await request.json()) as MfaReauthRequest
        state.regenerated.push(body)
        if (state.mfa.reauthRequired && body.currentPassword !== 'rahasia-123') {
          return problemResponse(422, 'CURRENT_PASSWORD_INVALID')
        }
        state.mfa = { ...state.mfa, recoveryCodesRemaining: 10 }
        return HttpResponse.json<RecoveryCodes>({ recoveryCodes: CODES })
      }),
      http.post('/api/v1/me/mfa/disable', async ({ request }) => {
        state.disabled.push((await request.json()) as MfaReauthRequest)
        state.mfa = myMfa()
        return new HttpResponse(null, { status: 204 })
      }),
    )
    return state
  }

  it('shows the state, warns about few codes and makes new ones with the password', async () => {
    const state = securityApi(
      myMfa({
        enabled: true,
        required: true,
        enabledAt: '2026-12-08T03:00:00Z',
        recoveryCodesRemaining: 2,
        reauthRequired: true,
      }),
    )
    const user = userEvent.setup()
    renderRoute('/account/security')

    expect(await screen.findByText('Aktif sejak 8 Des 2026')).toBeVisible()
    expect(screen.getByText('Wajib untuk peranmu')).toBeVisible()
    expect(screen.getByText(/2 tersisa/)).toBeVisible()
    expect(screen.getByText('Tinggal sedikit')).toBeVisible()
    // Required for the role: no way to turn it off.
    expect(screen.queryByRole('button', { name: 'Nonaktifkan' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Buat ulang kode pemulihan' }))
    const sheet = await screen.findByRole('dialog', { name: 'Buat ulang kode pemulihan?' })
    await user.type(within(sheet).getByLabelText(/^Kata sandi saat ini/), 'rahasia-123')
    await user.click(within(sheet).getByRole('button', { name: 'Buat ulang' }))

    const codes = await screen.findByRole('dialog', { name: 'Kode pemulihan baru' })
    expect(within(codes).getAllByRole('listitem')).toHaveLength(10)
    expect(state.regenerated).toEqual([{ currentPassword: 'rahasia-123' }])
  })

  it('turns 2FA off when it is not required, and offers to turn it on', async () => {
    const state = securityApi(
      myMfa({ enabled: true, enabledAt: '2026-12-08T03:00:00Z', recoveryCodesRemaining: 8 }),
    )
    const user = userEvent.setup()
    renderRoute('/account/security')

    await user.click(await screen.findByRole('button', { name: 'Nonaktifkan' }))
    const sheet = await screen.findByRole('dialog', {
      name: 'Nonaktifkan verifikasi dua langkah?',
    })
    // A recent sign-in: no password asked.
    expect(within(sheet).queryByLabelText(/^Kata sandi saat ini/)).toBeNull()
    await user.click(within(sheet).getByRole('button', { name: 'Nonaktifkan' }))

    expect(await screen.findByText('Verifikasi dua langkah sudah dinonaktifkan.')).toBeVisible()
    expect(state.disabled).toEqual([{}])
    expect(await screen.findByRole('link', { name: 'Aktifkan' })).toHaveAttribute(
      'href',
      '/account/security/setup',
    )
  })
})

describe('Reset 2FA for a group user (OPS-05)', () => {
  const siti: GroupUserDetail = {
    id: meFixtures.companyAdmin.user.id,
    email: 'siti@example.test',
    fullName: 'Siti Rahma',
    status: 'active',
    lastLoginAt: null,
    avatarUrl: null,
    phone: null,
    locale: 'id',
    createdAt: '2026-11-01T02:00:00Z',
    groupRoles: [],
    companies: [],
    sessions: [],
    mfa: {
      enabled: true,
      required: true,
      enabledAt: '2026-12-01T03:00:00Z',
      viewerIsLastSuperAdmin: false,
    },
  }

  it('asks for a reason of at least five characters, then resets', async () => {
    const resets: MfaResetRequest[] = []
    let detail = siti
    server.use(
      signedInAs(meFixtures.superAdmin),
      http.get('/api/v1/group/users/:id', () => HttpResponse.json<GroupUserDetail>(detail)),
      http.post('/api/v1/group/users/:id/mfa/reset', async ({ request }) => {
        resets.push((await request.json()) as MfaResetRequest)
        detail = { ...siti, mfa: { ...siti.mfa, enabled: false, enabledAt: null } }
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const user = userEvent.setup()
    renderRoute(`/group/users/${siti.id}`)

    expect(await screen.findByText('Verifikasi dua langkah')).toBeVisible()
    await user.click(await screen.findByRole('button', { name: /Reset 2FA|Kelola/ }))
    if (!screen.queryByRole('dialog', { name: /Reset verifikasi/ })) {
      await user.click(await screen.findByRole('button', { name: 'Reset 2FA' }))
    }
    const sheet = await screen.findByRole('dialog', {
      name: 'Reset verifikasi dua langkah Siti Rahma?',
    })
    await user.type(within(sheet).getByLabelText(/^Alasan/), 'HP')
    await user.click(within(sheet).getByRole('button', { name: 'Reset 2FA' }))
    expect(within(sheet).getByText('Tulis alasan minimal 5 karakter.')).toBeVisible()
    await user.type(within(sheet).getByLabelText(/^Alasan/), ' hilang')
    expect(within(sheet).getByText('9/500')).toBeVisible()
    await user.click(within(sheet).getByRole('button', { name: 'Reset 2FA' }))

    expect(
      await screen.findByText('Verifikasi dua langkah Siti Rahma sudah direset.'),
    ).toBeVisible()
    expect(resets).toEqual([{ reason: 'HP hilang' }])
    expect(await screen.findByText('Wajib, belum diatur')).toBeVisible()
  })
})
