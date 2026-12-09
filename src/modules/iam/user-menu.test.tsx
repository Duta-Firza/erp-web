import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { meFixtures } from '@/test/fixtures'
import { setPrefersDark } from '@/test/media'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

const root = document.documentElement

/** jsdom applies no CSS, so the top bar and the sidebar menus are both present: use the first. */
async function openUserMenu(user: ReturnType<typeof userEvent.setup>) {
  const [trigger] = await screen.findAllByRole('button', { name: 'Menu akun' })
  if (!trigger) throw new Error('user menu not found')
  await user.click(trigger)
}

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
