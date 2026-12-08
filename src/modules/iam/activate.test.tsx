import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type {
  ActivationCheck,
  ActivationCheckRequest,
  ActivationRequest,
  ActivationResponse,
  MeResponse,
} from '@/api/generated/model'
import { ids, meFixtures } from '@/test/fixtures'
import { problemResponse } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

const PASSWORD = 'kopi-pagi-2026'

/** A visitor without a session until the activation succeeds, as the API behaves. */
function fakeActivationApi() {
  const state = { signedIn: false, checks: [] as string[], activations: [] as ActivationRequest[] }
  server.use(
    http.get('/api/v1/me', () =>
      state.signedIn
        ? HttpResponse.json<MeResponse>(meFixtures.superAdmin)
        : problemResponse(401, 'UNAUTHENTICATED'),
    ),
    http.post('/api/v1/auth/activation/check', async ({ request }) => {
      const { token } = (await request.json()) as ActivationCheckRequest
      state.checks.push(token)
      return token === 'good'
        ? HttpResponse.json<ActivationCheck>({
            email: 'budi@example.test',
            companyName: 'Duta Firza 18',
          })
        : problemResponse(422, 'TOKEN_INVALID')
    }),
    http.post('/api/v1/auth/activation', async ({ request }) => {
      const body = (await request.json()) as ActivationRequest
      state.activations.push(body)
      state.signedIn = true
      return HttpResponse.json<ActivationResponse>({
        user: meFixtures.superAdmin.user,
        company: { id: ids.df18, code: 'DF18' },
      })
    }),
  )
  return state
}

describe('activate page', () => {
  it('checks the token, sets the password and opens the inviting company', async () => {
    const api = fakeActivationApi()
    const user = userEvent.setup()
    const { router } = renderRoute('/activate#token=good')

    expect(await screen.findByLabelText(/^Email/)).toHaveValue('budi@example.test')
    expect(screen.getByText(/Kamu diundang ke Duta Firza 18\./)).toBeVisible()
    expect(api.checks).toEqual(['good'])

    await user.type(screen.getByLabelText(/^Kata sandi baru/), PASSWORD)
    await user.type(screen.getByLabelText(/^Ulangi kata sandi baru/), PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Aktifkan akun' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/df18')
    expect(api.activations).toEqual([{ token: 'good', password: PASSWORD }])
  })

  it('refuses the email as the password before calling the API', async () => {
    const api = fakeActivationApi()
    const user = userEvent.setup()
    renderRoute('/activate#token=good')

    await user.type(await screen.findByLabelText(/^Kata sandi baru/), 'Budi@Example.test')
    await user.type(screen.getByLabelText(/^Ulangi kata sandi baru/), 'Budi@Example.test')
    await user.click(screen.getByRole('button', { name: 'Aktifkan akun' }))

    expect(
      await screen.findByText('Kata sandi tidak boleh sama dengan alamat email.'),
    ).toBeVisible()
    expect(api.activations).toEqual([])
  })

  it('explains an invalid invitation and offers to sign in', async () => {
    fakeActivationApi()
    renderRoute('/activate#token=used')

    expect(await screen.findByRole('alert')).toHaveTextContent('Undangan tidak berlaku')
    expect(screen.getByRole('link', { name: 'Masuk' })).toHaveAttribute('href', '/login')
  })

  it('asks to open the email link again without a token', async () => {
    const api = fakeActivationApi()
    renderRoute('/activate')

    expect(await screen.findByRole('alert')).toHaveTextContent('Tautan tidak lengkap')
    expect(api.checks).toEqual([])
  })
})
