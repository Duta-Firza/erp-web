import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import type { MeResponse, MeUser, UpdateMeRequest } from '@/api/generated/model'
import { applyUserLanguage, followSuggestedLanguage, i18n } from '@/i18n'
import { meFixtures, problem } from '@/test/fixtures'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

/** `/me` and `PATCH /me` sharing one user, as the API does. */
function profileApi(initial: MeResponse = meFixtures.superAdmin) {
  let me = structuredClone(initial)
  const bodies: UpdateMeRequest[] = []
  server.use(
    http.get('/api/v1/me', () => HttpResponse.json<MeResponse>(me)),
    http.patch('/api/v1/me', async ({ request }) => {
      const body = (await request.json()) as UpdateMeRequest
      bodies.push(body)
      const user: MeUser = {
        ...me.user,
        ...(body.fullName !== undefined && { fullName: body.fullName }),
        ...(body.phone !== undefined && { phone: body.phone && `+62${body.phone.slice(1)}` }),
        ...(body.locale !== undefined && { locale: body.locale }),
        ...(body.showPhoneInDirectory !== undefined && {
          showPhoneInDirectory: body.showPhoneInDirectory,
        }),
      }
      me = { ...me, user }
      return HttpResponse.json<MeUser>(user)
    }),
  )
  return { bodies }
}

afterEach(async () => {
  await i18n.changeLanguage('id')
})

describe('the account page', () => {
  it('shows the profile with the email read-only', async () => {
    server.use(
      signedInAs({
        ...meFixtures.superAdmin,
        user: { ...meFixtures.superAdmin.user, phone: '+6281234567890' },
      }),
    )
    renderRoute('/account')

    expect(await screen.findByRole('heading', { level: 1, name: 'Akun saya' })).toBeVisible()
    expect(screen.getByLabelText(/^Nama lengkap/)).toHaveValue('Admin Grup')
    const email = screen.getByLabelText('Email')
    expect(email).toHaveValue('admin@example.test')
    expect(email).toHaveAttribute('readonly')
    expect(email).toHaveAccessibleDescription('Hubungi admin untuk mengubah email.')
    expect(screen.getByLabelText('Nomor telepon')).toHaveValue('+6281234567890')
    expect(
      screen.getByRole('switch', { name: 'Tampilkan nomor telepon di direktori' }),
    ).not.toBeChecked()
    // Nothing changed yet.
    expect(screen.getByRole('button', { name: 'Simpan' })).toBeDisabled()
  })

  it('saves only the changed fields and switches the language right away', async () => {
    const { bodies } = profileApi()
    const user = userEvent.setup()
    renderRoute('/account')
    await screen.findByRole('heading', { level: 1, name: 'Akun saya' })

    await user.type(screen.getByLabelText('Nomor telepon'), '081234567890')
    await user.click(screen.getByRole('switch', { name: 'Tampilkan nomor telepon di direktori' }))
    await user.selectOptions(screen.getByLabelText('Bahasa'), 'en')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'My account' })).toBeVisible()
    expect(bodies).toEqual([{ phone: '081234567890', locale: 'en', showPhoneInDirectory: true }])
    // The form shows what the API stored, and nothing is left to save.
    expect(screen.getByLabelText('Phone number')).toHaveValue('+6281234567890')
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('checks the name before saving', async () => {
    const { bodies } = profileApi()
    const user = userEvent.setup()
    renderRoute('/account')
    const name = await screen.findByLabelText(/^Nama lengkap/)

    await user.clear(name)
    await user.type(name, 'A')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    expect(await screen.findByText('Nama lengkap harus 2–120 karakter.')).toBeVisible()
    expect(bodies).toEqual([])
  })

  it("shows the API's field errors at the field", async () => {
    server.use(
      http.patch('/api/v1/me', () =>
        HttpResponse.json(
          {
            ...problem(422, 'VALIDATION_FAILED'),
            errors: [{ path: 'phone', code: 'invalid_format', message: 'Invalid phone' }],
          },
          { status: 422 },
        ),
      ),
    )
    const user = userEvent.setup()
    renderRoute('/account')
    await user.type(await screen.findByLabelText('Nomor telepon'), '0800000')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    await waitFor(() =>
      expect(screen.getByLabelText('Nomor telepon')).toHaveAttribute('aria-invalid', 'true'),
    )
  })

  it('asks before removing the photo', async () => {
    const bodies: UpdateMeRequest[] = []
    const withPhoto = {
      ...meFixtures.superAdmin,
      user: { ...meFixtures.superAdmin.user, avatarUrl: 'https://storage.test/avatar.png' },
    }
    server.use(
      signedInAs(withPhoto),
      http.patch('/api/v1/me', async ({ request }) => {
        bodies.push((await request.json()) as UpdateMeRequest)
        return HttpResponse.json<MeUser>({ ...withPhoto.user, avatarUrl: null })
      }),
    )
    const user = userEvent.setup()
    renderRoute('/account')

    await user.click(await screen.findByRole('button', { name: 'Hapus foto' }))
    await user.click(await screen.findByRole('button', { name: 'Hapus foto' }))

    expect(await screen.findByText('Foto profil Anda telah dihapus.')).toBeVisible()
    expect(bodies).toEqual([{ avatarFileId: null }])
    expect(screen.getByRole('button', { name: 'Tambah foto' })).toBeVisible()
  })
})

describe('the language', () => {
  afterEach(() => window.localStorage.removeItem('erp.language'))

  it("signed in, follows the user's language over the device's", async () => {
    window.localStorage.setItem('erp.language', 'id')
    applyUserLanguage('en')
    expect(i18n.resolvedLanguage).toBe('en')
    // Nothing is stored: the public pages keep the device's choice.
    expect(window.localStorage.getItem('erp.language')).toBe('id')
  })

  it("on public pages, the device's choice wins over the suggestion", async () => {
    window.localStorage.setItem('erp.language', 'id')
    await i18n.changeLanguage('en')
    followSuggestedLanguage('en')
    expect(i18n.resolvedLanguage).toBe('id')
    window.localStorage.removeItem('erp.language')
    followSuggestedLanguage('en')
    expect(i18n.resolvedLanguage).toBe('en')
  })

  it('applies the user language after sign-in', async () => {
    window.localStorage.setItem('erp.language', 'id')
    server.use(
      signedInAs({
        ...meFixtures.superAdmin,
        user: { ...meFixtures.superAdmin.user, locale: 'en' },
      }),
    )
    renderRoute('/account')
    expect(await screen.findByRole('heading', { level: 1, name: 'My account' })).toBeVisible()
  })
})
