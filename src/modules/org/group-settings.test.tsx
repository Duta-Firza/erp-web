import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type { GroupSettings, MeResponse, UpdateGroupSettingsRequest } from '@/api/generated/model'
import { groupSettingsFixture, meFixtures, problem } from '@/test/fixtures'
import { setViewportWidth } from '@/test/media'
import { problemResponse, signedInAs, signedOut } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

function fakeSettingsApi() {
  const state = {
    settings: { ...groupSettingsFixture },
    patches: [] as UpdateGroupSettingsRequest[],
  }
  server.use(
    http.get('/api/v1/group/settings', () => HttpResponse.json<GroupSettings>(state.settings)),
    http.patch('/api/v1/group/settings', async ({ request }) => {
      const body = (await request.json()) as UpdateGroupSettingsRequest
      state.patches.push(body)
      state.settings = { ...state.settings, ...body, updatedAt: '2026-12-02T03:00:00Z' }
      return HttpResponse.json<GroupSettings>(state.settings)
    }),
  )
  return state
}

const readOnlyAdmin: MeResponse = {
  ...meFixtures.companyAdmin,
  groupRoles: [],
  groupPermissions: ['org.group_settings.read'],
}

describe('group settings', () => {
  it('saves only the changed fields', async () => {
    const api = fakeSettingsApi()
    const user = userEvent.setup()
    renderRoute('/group/settings')
    const name = await screen.findByLabelText(/^Nama grup/)
    const save = screen.getByRole('button', { name: 'Simpan' })

    expect(name).toHaveValue('Duta Firza Group')
    expect(screen.getByLabelText(/^Zona waktu bawaan/)).toHaveValue('Asia/Jakarta')
    expect(screen.getByLabelText(/^Bahasa bawaan/)).toHaveValue('id')
    expect(save).toBeDisabled()

    await user.clear(name)
    await user.type(name, 'Duta Firza Holding')
    await user.selectOptions(screen.getByLabelText(/^Zona waktu bawaan/), 'Asia/Makassar')
    await user.click(save)

    expect(await screen.findByText('Sip, pengaturan grup sudah disimpan.')).toBeVisible()
    expect(api.patches).toEqual([{ name: 'Duta Firza Holding', defaultTimezone: 'Asia/Makassar' }])
    await waitFor(() => expect(save).toBeDisabled())
  })

  it('validates the name before saving', async () => {
    const api = fakeSettingsApi()
    const user = userEvent.setup()
    renderRoute('/group/settings')
    const name = await screen.findByLabelText(/^Nama grup/)

    await user.clear(name)
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Masukkan nama grup.')).toBeVisible()

    await user.type(name, 'D')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Nama grup harus 2–100 karakter.')).toBeVisible()
    expect(api.patches).toEqual([])
  })

  it('shows field errors from the API next to the field', async () => {
    server.use(
      http.patch('/api/v1/group/settings', () =>
        HttpResponse.json(
          {
            ...problem(422, 'VALIDATION_FAILED'),
            errors: [{ path: 'name', code: 'too_big', message: 'Too big' }],
          },
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    )
    const user = userEvent.setup()
    renderRoute('/group/settings')
    const name = await screen.findByLabelText(/^Nama grup/)

    await user.type(name, ' Baru')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    expect(await screen.findByText('Isian ini belum sesuai. Periksa lagi, ya.')).toBeVisible()
    expect(name).toHaveAttribute('aria-invalid', 'true')
  })

  it('is read-only without the update permission', async () => {
    server.use(signedInAs(readOnlyAdmin))
    renderRoute('/group/settings')

    expect(await screen.findByLabelText(/^Nama grup/)).toBeDisabled()
    expect(
      screen.getByText('Kamu bisa melihat pengaturan ini, tapi belum bisa mengubahnya.'),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Simpan' })).toBeNull()
  })

  it('shows the no-access state when the API refuses', async () => {
    server.use(http.get('/api/v1/group/settings', () => problemResponse(403, 'FORBIDDEN')))
    renderRoute('/group/settings')

    expect(await screen.findByText('Tidak ada akses')).toBeVisible()
  })

  it('puts Save in the page header on desktop', async () => {
    setViewportWidth(1280)
    renderRoute('/group/settings')
    await screen.findByLabelText(/^Nama grup/)

    const header = screen.getByRole('heading', { level: 1, name: 'Pengaturan grup' }).closest('div')
      ?.parentElement as HTMLElement
    expect(within(header).getByRole('button', { name: 'Simpan' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Bagian pengaturan' })).toBeInTheDocument()
  })
})

describe('group area', () => {
  it('opens the first group page the user may use from /group', async () => {
    const settingsOnly: MeResponse = {
      ...meFixtures.employee,
      groupPermissions: ['org.group_settings.read'],
    }
    server.use(signedInAs(settingsOnly))
    const { router } = renderRoute('/group')

    expect(await screen.findByRole('heading', { level: 1, name: 'Pengaturan grup' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/group/settings')
  })

  it('shows the group navigation, with a way back to the app', async () => {
    renderRoute('/group/settings')
    await screen.findByRole('heading', { level: 1, name: 'Pengaturan grup' })

    const tabs = screen
      .getAllByRole('navigation', { name: 'Navigasi utama' })
      .find((nav) => nav.closest('aside') === null) as HTMLElement
    expect(
      within(tabs)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Perusahaan', 'Pengguna', 'Hari libur', 'Lainnya'])
  })

  it('lists the other group pages and the way back to the app under "Lainnya"', async () => {
    renderRoute('/group/more')
    await screen.findByRole('heading', { level: 1, name: 'Lainnya' })
    const main = screen.getByRole('main')
    expect(within(main).getByRole('link', { name: /^Admin/ })).toHaveAttribute(
      'href',
      '/group/admins',
    )
    expect(within(main).getByRole('link', { name: /^Audit/ })).toHaveAttribute(
      'href',
      '/group/audit',
    )
    expect(within(main).getByRole('link', { name: /^Pengaturan(?! notifikasi)/ })).toHaveAttribute(
      'href',
      '/group/settings',
    )
    expect(within(main).getByRole('link', { name: /^Aplikasi/ })).toHaveAttribute('href', '/')
    // The sidebar lists every page itself, so it has no "Lainnya".
    const sidebar = screen
      .getAllByRole('navigation', { name: 'Navigasi utama' })
      .find((nav) => nav.closest('aside') !== null) as HTMLElement
    expect(within(sidebar).queryByRole('link', { name: 'Lainnya' })).not.toBeInTheDocument()
    expect(within(sidebar).getByRole('link', { name: 'Audit' })).toBeInTheDocument()
  })

  it('shows the no-access state to users without group permissions', async () => {
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/group/settings')

    expect(await screen.findByText('Tidak ada akses')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Kembali ke aplikasi' })).toHaveAttribute('href', '/')
  })
})

describe('login branding', () => {
  it('shows the group name and initials, and follows the group language', async () => {
    server.use(
      signedOut,
      http.get('/api/v1/branding', () =>
        HttpResponse.json({ groupName: 'Duta Firza Group', logoUrl: null, defaultLocale: 'en' }),
      ),
    )
    renderRoute('/login')

    expect(await screen.findByText('Duta Firza Group')).toBeVisible()
    expect(screen.getByText('DF')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()
  })

  it('keeps the language the user picked on this device', async () => {
    window.localStorage.setItem('erp.language', 'id')
    server.use(
      signedOut,
      http.get('/api/v1/branding', () =>
        HttpResponse.json({ groupName: 'Duta Firza Group', logoUrl: null, defaultLocale: 'en' }),
      ),
    )
    renderRoute('/login')

    expect(await screen.findByText('Duta Firza Group')).toBeVisible()
    expect(screen.getByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
  })

  it('falls back to the app name when branding cannot be loaded', async () => {
    server.use(
      signedOut,
      http.get('/api/v1/branding', () => HttpResponse.error()),
    )
    renderRoute('/login')

    expect(await screen.findByText('BILO by Duta Firza')).toBeVisible()
  })
})
