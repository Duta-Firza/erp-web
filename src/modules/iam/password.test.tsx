import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type {
  ChangePasswordRequest,
  PasswordResetConfirmRequest,
  PasswordResetRequest,
} from '@/api/generated/model'
import { problem } from '@/test/fixtures'
import { problemResponse, signedOut } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'
import { tokenFromFragment } from './fragment-token'
import { passwordEqualsEmail, passwordLength } from './password-policy'

const NEW_PASSWORD = 'kopi-pagi-2026'

describe('password policy helpers', () => {
  it('counts characters, not UTF-16 units', () => {
    expect(passwordLength('kata-sandi')).toBe(10)
    expect(passwordLength('🔑🔑🔑🔑🔑')).toBe(5)
  })

  it('compares with the email ignoring case and spaces', () => {
    expect(passwordEqualsEmail(' Admin@Example.test ', 'admin@example.test')).toBe(true)
    expect(passwordEqualsEmail('admin@example.test1', 'admin@example.test')).toBe(false)
    expect(passwordEqualsEmail('anything', undefined)).toBe(false)
  })
})

describe('tokenFromFragment', () => {
  it('reads the token with or without the hash sign', () => {
    expect(tokenFromFragment('#token=abc.DEF_123')).toBe('abc.DEF_123')
    expect(tokenFromFragment('token=abc')).toBe('abc')
    expect(tokenFromFragment('other=1&token=xyz')).toBe('xyz')
  })

  it('returns null without a token', () => {
    expect(tokenFromFragment('')).toBeNull()
    expect(tokenFromFragment('#token=')).toBeNull()
    expect(tokenFromFragment('#section')).toBeNull()
  })
})

describe('forgot password', () => {
  it('shows the same confirmation after sending the request', async () => {
    const bodies: PasswordResetRequest[] = []
    server.use(
      signedOut,
      http.post('/api/v1/auth/password-reset/request', async ({ request }) => {
        bodies.push((await request.json()) as PasswordResetRequest)
        return new HttpResponse(null, { status: 202 })
      }),
    )
    const user = userEvent.setup()
    renderRoute('/forgot-password')
    await screen.findByRole('heading', { level: 1, name: 'Lupa kata sandi' })

    await user.click(screen.getByRole('button', { name: 'Kirim tautan' }))
    expect(await screen.findByText('Masukkan emailmu.')).toBeVisible()

    await user.type(screen.getByLabelText(/^Email/), ' rina@example.test ')
    await user.click(screen.getByRole('button', { name: 'Kirim tautan' }))

    const status = (await screen.findByText('Cek emailmu, ya')).closest('[role="status"]')
    expect(status).not.toBeNull()
    expect(status).toHaveTextContent('Kalau rina@example.test terdaftar')
    expect(bodies).toEqual([{ email: 'rina@example.test' }])
  })

  it('says when the request could not be sent', async () => {
    server.use(
      signedOut,
      http.post('/api/v1/auth/password-reset/request', () => HttpResponse.error()),
    )
    const user = userEvent.setup()
    renderRoute('/forgot-password')
    await user.type(await screen.findByLabelText(/^Email/), 'rina@example.test')
    await user.click(screen.getByRole('button', { name: 'Kirim tautan' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Server belum bisa dihubungi')
  })
})

describe('reset password', () => {
  it('sets the new password with the token from the link and opens the login page', async () => {
    const bodies: PasswordResetConfirmRequest[] = []
    server.use(
      signedOut,
      http.post('/api/v1/auth/password-reset/confirm', async ({ request }) => {
        bodies.push((await request.json()) as PasswordResetConfirmRequest)
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const user = userEvent.setup()
    const { router } = renderRoute('/reset-password#token=abc123')
    await screen.findByRole('heading', { level: 1, name: 'Atur ulang kata sandi' })

    const rules = screen.getByRole('list', { name: 'Syarat kata sandi' })
    const [length] = within(rules).getAllByRole('listitem')
    expect(length).toHaveAttribute('data-state', 'unmet')
    await user.type(screen.getByLabelText(/^Kata sandi baru/), NEW_PASSWORD)
    expect(length).toHaveAttribute('data-state', 'met')
    expect(length).toHaveTextContent('(terpenuhi)')
    // The checklist is read with the field.
    expect(screen.getByLabelText(/^Kata sandi baru/)).toHaveAttribute('aria-describedby', rules.id)
    await user.type(screen.getByLabelText(/^Ulangi kata sandi baru/), NEW_PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Simpan kata sandi' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
    expect(
      screen.getByText('Sip, kata sandimu sudah diatur ulang.', { exact: false }),
    ).toBeVisible()
    expect(router.state.location.search).toEqual({ notice: 'password-reset' })
    expect(bodies).toEqual([{ token: 'abc123', newPassword: NEW_PASSWORD }])
  })

  it('checks the length and the repetition before calling the API', async () => {
    let calls = 0
    server.use(
      signedOut,
      http.post('/api/v1/auth/password-reset/confirm', () => {
        calls += 1
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const user = userEvent.setup()
    renderRoute('/reset-password#token=abc123')
    await user.type(await screen.findByLabelText(/^Kata sandi baru/), 'pendek')
    await user.type(screen.getByLabelText(/^Ulangi kata sandi baru/), 'lain')
    await user.click(screen.getByRole('button', { name: 'Simpan kata sandi' }))

    expect(await screen.findByText('Kata sandi minimal 10 karakter.')).toBeVisible()
    expect(screen.getByText('Kedua kata sandi tidak sama.')).toBeVisible()
    expect(calls).toBe(0)
  })

  it('shows a password the API refuses as too common at the field', async () => {
    server.use(
      signedOut,
      http.post('/api/v1/auth/password-reset/confirm', () =>
        HttpResponse.json(
          {
            ...problem(422, 'PASSWORD_POLICY_VIOLATED'),
            errors: [{ path: 'newPassword', code: 'too_common', message: 'Too common.' }],
          },
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    )
    const user = userEvent.setup()
    renderRoute('/reset-password#token=abc123')
    await user.type(await screen.findByLabelText(/^Kata sandi baru/), 'qwertyuiop')
    await user.type(screen.getByLabelText(/^Ulangi kata sandi baru/), 'qwertyuiop')
    await user.click(screen.getByRole('button', { name: 'Simpan kata sandi' }))

    expect(
      await screen.findByText('Kata sandi ini terlalu umum. Pilih kata sandi lain.'),
    ).toBeVisible()
    expect(screen.getByLabelText(/^Kata sandi baru/)).toHaveAttribute('aria-invalid', 'true')
  })

  it('offers a new link when the token is no longer valid', async () => {
    server.use(
      signedOut,
      http.post('/api/v1/auth/password-reset/confirm', () => problemResponse(422, 'TOKEN_INVALID')),
    )
    const user = userEvent.setup()
    renderRoute('/reset-password#token=used')
    await user.type(await screen.findByLabelText(/^Kata sandi baru/), NEW_PASSWORD)
    await user.type(screen.getByLabelText(/^Ulangi kata sandi baru/), NEW_PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Simpan kata sandi' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Tautan tidak berlaku')
    expect(screen.getByRole('link', { name: 'Minta tautan baru' })).toHaveAttribute(
      'href',
      '/forgot-password',
    )
  })

  it('explains what to do when the link has no token', async () => {
    server.use(signedOut)
    renderRoute('/reset-password')

    expect(await screen.findByRole('alert')).toHaveTextContent('Tautan tidak lengkap')
    expect(screen.queryByLabelText(/^Kata sandi baru/)).toBeNull()
  })
})

describe('change password', () => {
  it('shows a wrong current password at its field, then saves', async () => {
    const bodies: ChangePasswordRequest[] = []
    server.use(
      http.post('/api/v1/me/password', async ({ request }) => {
        const body = (await request.json()) as ChangePasswordRequest
        bodies.push(body)
        return body.currentPassword === 'rahasia-123'
          ? new HttpResponse(null, { status: 204 })
          : problemResponse(422, 'CURRENT_PASSWORD_INVALID')
      }),
    )
    const user = userEvent.setup()
    renderRoute('/account/password')
    await screen.findByRole('heading', { level: 1, name: 'Ubah kata sandi' })

    await user.type(screen.getByLabelText(/^Kata sandi saat ini/), 'salah-sekali')
    await user.type(screen.getByLabelText(/^Kata sandi baru/), NEW_PASSWORD)
    await user.type(screen.getByLabelText(/^Ulangi kata sandi baru/), NEW_PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    expect(await screen.findByText('Kata sandi saat ini salah.')).toBeVisible()
    expect(screen.getByLabelText(/^Kata sandi saat ini/)).toHaveFocus()

    await user.clear(screen.getByLabelText(/^Kata sandi saat ini/))
    await user.type(screen.getByLabelText(/^Kata sandi saat ini/), 'rahasia-123')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    expect(await screen.findByText(/Sip, kata sandimu sudah diubah\./)).toBeVisible()
    expect(bodies.at(-1)).toEqual({ currentPassword: 'rahasia-123', newPassword: NEW_PASSWORD })
  })

  it('says when too many wrong current passwords locked the change', async () => {
    server.use(
      http.post('/api/v1/me/password', () =>
        problemResponse(429, 'TOO_MANY_ATTEMPTS', { 'Retry-After': '900' }),
      ),
    )
    const user = userEvent.setup()
    renderRoute('/account/password')
    await user.type(await screen.findByLabelText(/^Kata sandi saat ini/), 'salah-sekali')
    await user.type(screen.getByLabelText(/^Kata sandi baru/), NEW_PASSWORD)
    await user.type(screen.getByLabelText(/^Ulangi kata sandi baru/), NEW_PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Terlalu banyak kata sandi saat ini yang salah\. Coba lagi setelah pukul/,
    )
  })

  it('refuses the email as the new password', async () => {
    const user = userEvent.setup()
    renderRoute('/account/password')
    await user.type(await screen.findByLabelText(/^Kata sandi saat ini/), 'rahasia-123')
    await user.type(screen.getByLabelText(/^Kata sandi baru/), 'admin@example.test')
    await user.type(screen.getByLabelText(/^Ulangi kata sandi baru/), 'admin@example.test')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    expect(
      await screen.findByText('Kata sandi tidak boleh sama dengan alamat email.'),
    ).toBeVisible()
  })
})
