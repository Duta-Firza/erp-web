import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type { LoginRequest, LoginResponse, MeResponse } from '@/api/generated/model'
import { meFixtures } from '@/test/fixtures'
import { problemResponse, signedOut } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

/** A tiny session-aware API: `/me` answers 401 until the right credentials are posted. */
function fakeAuthApi({ signedIn = false } = {}) {
  const state = { signedIn, logins: [] as LoginRequest[], logouts: 0 }
  server.use(
    http.get('/api/v1/me', () =>
      state.signedIn
        ? HttpResponse.json<MeResponse>(meFixtures.superAdmin)
        : problemResponse(401, 'UNAUTHENTICATED'),
    ),
    http.post('/api/v1/auth/login', async ({ request }) => {
      const body = (await request.json()) as LoginRequest
      state.logins.push(body)
      if (body.email.toLowerCase() !== 'admin@example.test' || body.password !== 'rahasia-123') {
        return problemResponse(401, 'INVALID_CREDENTIALS')
      }
      state.signedIn = true
      return HttpResponse.json<LoginResponse>({
        status: 'signed_in',
        user: meFixtures.superAdmin.user,
      })
    }),
    http.post('/api/v1/auth/logout', () => {
      state.logouts += 1
      state.signedIn = false
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return state
}

async function fillLogin(email: string, password: string) {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText(/^Email/), email)
  await user.type(screen.getByLabelText(/^Kata sandi/), password)
  await user.click(screen.getByRole('button', { name: 'Masuk' }))
  return user
}

describe('route guard', () => {
  it('sends a visitor without a session to the login page, keeping the target', async () => {
    server.use(signedOut)
    const { router } = renderRoute('/df/attendance?tab=history')

    expect(await screen.findByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toEqual({ redirect: '/df/attendance?tab=history' })
    expect(
      screen.queryByText('Sesimu sudah berakhir. Masuk lagi untuk melanjutkan, ya.'),
    ).toBeNull()
  })

  it('shows a retry page when /me cannot be loaded for another reason', async () => {
    let calls = 0
    server.use(
      http.get('/api/v1/me', () => {
        calls += 1
        return calls === 1
          ? HttpResponse.error()
          : HttpResponse.json<MeResponse>(meFixtures.superAdmin)
      }),
    )
    const user = userEvent.setup()
    renderRoute('/df')

    expect(await screen.findByText('Ups, BILO belum bisa dimuat')).toBeVisible()
    expect(
      screen.getByText('Server belum bisa dihubungi. Periksa koneksi internetmu, lalu coba lagi.'),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()
  })
})

describe('login page', () => {
  it('signs in and opens the page the user asked for', async () => {
    const api = fakeAuthApi()
    const { router } = renderRoute('/login?redirect=%2Fdf%2Fattendance')
    await screen.findByRole('heading', { level: 1, name: 'Masuk' })

    await fillLogin('  Admin@Example.test ', 'rahasia-123')

    expect(await screen.findByRole('heading', { level: 1, name: 'Absensi' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/df/attendance')
    // The email is sent trimmed; the API matches it case-insensitively.
    expect(api.logins).toEqual([{ email: 'Admin@Example.test', password: 'rahasia-123' }])
  })

  it('ignores a redirect to another origin and opens / instead', async () => {
    fakeAuthApi()
    const { router } = renderRoute('/login?redirect=https%3A%2F%2Fevil.example%2F')
    await screen.findByRole('heading', { level: 1, name: 'Masuk' })

    await fillLogin('admin@example.test', 'rahasia-123')

    // The super admin has several companies and none used before: the company picker.
    expect(await screen.findByRole('heading', { level: 1, name: 'Pilih perusahaan' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/')
  })

  it('validates the fields before calling the API', async () => {
    const api = fakeAuthApi()
    const user = userEvent.setup()
    renderRoute('/login')
    await screen.findByRole('heading', { level: 1, name: 'Masuk' })

    await user.click(screen.getByRole('button', { name: 'Masuk' }))
    expect(await screen.findByText('Masukkan emailmu.')).toBeVisible()
    expect(screen.getByText('Masukkan kata sandimu.')).toBeVisible()
    expect(screen.getByLabelText(/^Email/)).toHaveAttribute('aria-invalid', 'true')

    await user.type(screen.getByLabelText(/^Email/), 'not-an-email')
    await user.click(screen.getByRole('button', { name: 'Masuk' }))
    expect(await screen.findByText('Masukkan alamat email yang valid.')).toBeVisible()
    expect(api.logins).toEqual([])
  })

  it('says the credentials are wrong and clears the password', async () => {
    fakeAuthApi()
    renderRoute('/login')
    await screen.findByRole('heading', { level: 1, name: 'Masuk' })

    await fillLogin('admin@example.test', 'salah')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email atau kata sandi tidak cocok. Periksa lagi, ya.',
    )
    expect(screen.getByLabelText(/^Kata sandi/)).toHaveValue('')
  })

  it('tells a locked-out user when to try again', async () => {
    server.use(
      signedOut,
      http.post('/api/v1/auth/login', () =>
        problemResponse(429, 'TOO_MANY_ATTEMPTS', { 'Retry-After': '900' }),
      ),
    )
    renderRoute('/login')
    await screen.findByRole('heading', { level: 1, name: 'Masuk' })

    await fillLogin('admin@example.test', 'salah')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Terlalu banyak percobaan masuk\. Coba lagi setelah pukul \d{2}[.:]\d{2}, ya\./,
    )
  })

  it('tells a disabled user that the account is disabled', async () => {
    server.use(
      signedOut,
      http.post('/api/v1/auth/login', () => problemResponse(403, 'ACCOUNT_DISABLED')),
    )
    renderRoute('/login')
    await screen.findByRole('heading', { level: 1, name: 'Masuk' })

    await fillLogin('admin@example.test', 'rahasia-123')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Akunmu sedang dinonaktifkan. Hubungi admin untuk bantuan.',
    )
  })

  it('shows and hides the password', async () => {
    server.use(signedOut)
    const user = userEvent.setup()
    renderRoute('/login')
    await screen.findByRole('heading', { level: 1, name: 'Masuk' })
    const password = screen.getByLabelText(/^Kata sandi/)
    const toggle = screen.getByRole('button', { name: 'Tampilkan kata sandi' })

    expect(password).toHaveAttribute('type', 'password')
    expect(password).toHaveAttribute('autocomplete', 'current-password')
    expect(screen.getByLabelText(/^Email/)).toHaveAttribute('autocomplete', 'username')
    await user.click(toggle)
    expect(password).toHaveAttribute('type', 'text')
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
  })

  it('switches the language', async () => {
    server.use(signedOut)
    const user = userEvent.setup()
    renderRoute('/login')
    await screen.findByRole('heading', { level: 1, name: 'Masuk' })

    await user.click(screen.getByRole('radio', { name: 'English' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()
  })

  it('skips the form for a user who is already signed in', async () => {
    const { router } = renderRoute('/login?redirect=%2Fdf%2Frequests')

    expect(await screen.findByRole('heading', { level: 1, name: 'Pengajuan' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/df/requests')
  })
})

describe('session expiry', () => {
  it('shows a toast and opens the login page when the session ends during use', async () => {
    const api = fakeAuthApi({ signedIn: true })
    const { router, queryClient } = renderRoute('/df/more')
    await screen.findByRole('heading', { level: 1, name: 'Lainnya' })

    api.signedIn = false
    await queryClient.refetchQueries()

    expect(
      await screen.findByText('Sesimu sudah berakhir. Masuk lagi untuk melanjutkan, ya.'),
    ).toBeVisible()
    expect(await screen.findByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
    expect(router.state.location.search).toEqual({ redirect: '/df/more' })
  })
})

describe('sign out', () => {
  it('asks for confirmation, signs out and opens the login page', async () => {
    const api = fakeAuthApi({ signedIn: true })
    const user = userEvent.setup()
    const { router } = renderRoute('/df/more')
    await screen.findByRole('heading', { level: 1, name: 'Lainnya' })
    expect(screen.getByText('admin@example.test')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Keluar' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Keluar dari BILO?' })
    await user.click(within(dialog).getByRole('button', { name: 'Keluar' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toEqual({})
    expect(api.logouts).toBe(1)
    expect(await screen.findByText('Kamu sudah keluar. Sampai jumpa lagi!')).toBeVisible()
    expect(
      screen.queryByText('Sesimu sudah berakhir. Masuk lagi untuk melanjutkan, ya.'),
    ).toBeNull()
  })

  it('keeps the user signed in when signing out fails', async () => {
    server.use(http.post('/api/v1/auth/logout', () => HttpResponse.error()))
    const user = userEvent.setup()
    const { router } = renderRoute('/df/more')
    await screen.findByRole('heading', { level: 1, name: 'Lainnya' })

    await user.click(screen.getByRole('button', { name: 'Keluar' }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Keluar' }))

    expect(
      await screen.findByText(
        'Server belum bisa dihubungi. Periksa koneksi internetmu, lalu coba lagi.',
      ),
    ).toBeVisible()
    await waitFor(() => expect(router.state.location.pathname).toBe('/df/more'))
  })
})
