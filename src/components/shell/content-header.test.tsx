import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import type { MeResponse, MeUser, UpdateMeRequest } from '@/api/generated/model'
import { i18n } from '@/i18n'
import { meFixtures } from '@/test/fixtures'
import { setViewportWidth } from '@/test/media'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

/** The content header (768 px and up). jsdom applies no CSS, so the top app bar is a banner too. */
function contentHeader() {
  const header = screen.getAllByRole('banner').at(-1)
  if (!header) throw new Error('content header not found')
  return header
}

/** `/me` and `PATCH /me` sharing one user, as the API does. */
function meApi(initial: MeResponse) {
  let me = structuredClone(initial)
  const bodies: UpdateMeRequest[] = []
  server.use(
    http.get('/api/v1/me', () => HttpResponse.json<MeResponse>(me)),
    http.patch('/api/v1/me', async ({ request }) => {
      const body = (await request.json()) as UpdateMeRequest
      bodies.push(body)
      const user: MeUser = { ...me.user, ...(body.locale !== undefined && { locale: body.locale }) }
      me = { ...me, user }
      return HttpResponse.json<MeUser>(user)
    }),
  )
  return { bodies }
}

afterEach(async () => {
  await i18n.changeLanguage('id')
})

describe('content header', () => {
  it('holds the language and theme switches before the bell, and the user menu last', async () => {
    setViewportWidth(1280)
    meApi(meFixtures.companyAdmin)
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    const header = contentHeader()
    const language = within(header).getByRole('button', { name: 'Bahasa: ID' })
    const theme = within(header).getByRole('button', { name: 'Ganti ke mode gelap' })
    const bell = within(header).getByRole('button', { name: /^Notifikasi/ })
    const buttons = within(header).getAllByRole('button')
    expect(buttons.indexOf(language)).toBeLessThan(buttons.indexOf(theme))
    expect(buttons.indexOf(theme)).toBeLessThan(buttons.indexOf(bell))
    expect(buttons.at(-1)).toHaveAccessibleName(/^Menu akun/)
  })

  it('saves the language to the account and applies it at once', async () => {
    setViewportWidth(1280)
    const user = userEvent.setup()
    const { bodies } = meApi(meFixtures.companyAdmin)
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    await user.click(within(contentHeader()).getByRole('button', { name: 'Bahasa: ID' }))
    expect(screen.getByRole('menuitemradio', { name: 'Bahasa Indonesia' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await user.click(screen.getByRole('menuitemradio', { name: 'English' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Home' })).toBeVisible()
    expect(bodies).toEqual([{ locale: 'en' }])
    expect(within(contentHeader()).getByRole('button', { name: 'Language: EN' })).toBeVisible()
  })

  it('switches between light and dark, and remembers it on this device', async () => {
    setViewportWidth(1280)
    const user = userEvent.setup()
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    await user.click(within(contentHeader()).getByRole('button', { name: 'Ganti ke mode gelap' }))
    expect(document.documentElement).toHaveClass('dark')
    expect(window.localStorage.getItem('erp.theme')).toBe('dark')

    await user.click(within(contentHeader()).getByRole('button', { name: 'Ganti ke mode terang' }))
    expect(document.documentElement).not.toHaveClass('dark')
    expect(window.localStorage.getItem('erp.theme')).toBe('light')
  })

  it('shows the name with the roles of the current company under it, cut with "…"', async () => {
    setViewportWidth(1280)
    meApi(meFixtures.companyAdmin)
    const { router } = renderRoute('/df18/attendance')
    await screen.findByRole('heading', { level: 1, name: 'Absensi' })

    const profile = within(contentHeader()).getByRole('button', { name: /^Menu akun/ })
    expect(profile).toHaveAccessibleName('Menu akun: Siti Rahma, Admin Perusahaan')
    expect(within(profile).getByText('Siti Rahma')).toHaveClass('truncate', 'text-sm')
    expect(within(profile).getByText('Admin Perusahaan')).toHaveClass('truncate', 'text-xs')

    // Another company, other roles.
    await router.navigate({ to: '/$company/attendance', params: { company: 'df' } })
    await waitFor(() =>
      expect(
        within(contentHeader()).getByRole('button', { name: /^Menu akun/ }),
      ).toHaveAccessibleName('Menu akun: Siti Rahma, Admin HR · Karyawan'),
    )
  })

  it('shows the group roles in the group area', async () => {
    setViewportWidth(1280)
    meApi(meFixtures.superAdmin)
    renderRoute('/group/companies')
    await screen.findByRole('heading', { level: 1 })

    expect(
      within(contentHeader()).getByRole('button', { name: /^Menu akun/ }),
    ).toHaveAccessibleName('Menu akun: Admin Grup, Super Admin Grup')
  })
})
