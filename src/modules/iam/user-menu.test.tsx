import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import type { MeUser, UpdateMeRequest } from '@/api/generated/model'
import { i18n } from '@/i18n'
import { meFixtures } from '@/test/fixtures'
import { setPrefersDark } from '@/test/media'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

const root = document.documentElement

/**
 * The phone's user menu, at the end of the top app bar. jsdom applies no CSS, so the content
 * header's menu ("Menu akun: <name>, <roles>") is present too.
 */
async function openUserMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Menu akun' }))
}

afterEach(async () => {
  await i18n.changeLanguage('id')
})

describe('UserMenu per width', () => {
  it('on phones, holds the language, saves a pick to the account and stays open', async () => {
    const user = userEvent.setup()
    const bodies: UpdateMeRequest[] = []
    server.use(
      signedInAs(meFixtures.companyAdmin),
      http.patch('/api/v1/me', async ({ request }) => {
        const body = (await request.json()) as UpdateMeRequest
        bodies.push(body)
        return HttpResponse.json<MeUser>({ ...meFixtures.companyAdmin.user, locale: 'en' })
      }),
    )
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    await openUserMenu(user)
    const languages = screen.getByRole('group', { name: 'Bahasa' })
    expect(within(languages).getByRole('menuitemradio', { name: 'Bahasa Indonesia' })).toBeChecked()
    await user.click(within(languages).getByRole('menuitemradio', { name: 'English' }))

    expect(await screen.findByRole('menuitemradio', { name: 'English' })).toBeChecked()
    expect(bodies).toEqual([{ locale: 'en' }])
    expect(screen.getByRole('menuitemcheckbox', { name: 'Dark mode' })).toBeVisible()
  })

  it('from 768 px, leaves the language and the theme to the buttons beside it', async () => {
    const user = userEvent.setup()
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    await user.click(screen.getByRole('button', { name: /^Menu akun: / }))
    const menu = screen.getByRole('menu')
    expect(within(menu).getByRole('menuitem', { name: 'Akun saya' })).toBeVisible()
    expect(within(menu).queryByRole('menuitemcheckbox')).not.toBeInTheDocument()
    expect(within(menu).queryByRole('menuitemradio')).not.toBeInTheDocument()
  })

  it('names the notification settings apart from the notification list', async () => {
    const user = userEvent.setup()
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    await openUserMenu(user)
    expect(screen.getByRole('menuitem', { name: 'Pengaturan notifikasi' })).toHaveAttribute(
      'href',
      '/account/notifications',
    )
    expect(screen.queryByRole('menuitem', { name: 'Notifikasi' })).not.toBeInTheDocument()
  })
})

describe('UserMenu "Mode gelap"', () => {
  it('switches between light and dark, saves the choice and keeps the menu open', async () => {
    const user = userEvent.setup()
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })
    expect(root).not.toHaveClass('dark')

    await openUserMenu(user)
    const darkMode = screen.getByRole('menuitemcheckbox', { name: 'Mode gelap' })
    expect(darkMode).not.toBeChecked()

    await user.click(darkMode)

    expect(root).toHaveClass('dark')
    expect(window.localStorage.getItem('erp.theme')).toBe('dark')
    expect(screen.getByRole('menuitemcheckbox', { name: 'Mode gelap' })).toBeChecked()

    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Mode gelap' }))

    expect(root).not.toHaveClass('dark')
    expect(window.localStorage.getItem('erp.theme')).toBe('light')
  })

  it('shows on when "Sistem" is chosen on a dark system', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem('erp.theme', 'system')
    setPrefersDark(true)
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    await openUserMenu(user)

    expect(screen.getByRole('menuitemcheckbox', { name: 'Mode gelap' })).toBeChecked()
    expect(root).toHaveClass('dark')
  })
})
