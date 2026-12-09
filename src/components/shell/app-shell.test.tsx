import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { meFixtures } from '@/test/fixtures'
import { setViewportWidth } from '@/test/media'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

/** jsdom applies no CSS, so both navs are in the DOM: pick each by its container. */
function bottomTabBar() {
  const nav = screen
    .getAllByRole('navigation', { name: 'Navigasi utama' })
    .find((element) => element.closest('aside') === null)
  if (!nav) throw new Error('bottom tab bar not found')
  return nav
}

function sidebar() {
  const aside = document.querySelector('aside')
  if (!aside) throw new Error('sidebar not found')
  return aside
}

/** The rail's toggle sits at the start of the content header, outside the rail. */
function railToggle() {
  const toggle = screen.getByRole('button', { name: 'Perluas menu' })
  expect(sidebar()).not.toContainElement(toggle)
  return toggle
}

describe('AppShell', () => {
  it('shows the five primary destinations in the bottom tab bar, with the active one marked', async () => {
    // Siti works in DF ("Pengajuan") and approves there ("Persetujuan").
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    const links = within(bottomTabBar()).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      'Beranda',
      'Absensi',
      'Pengajuan',
      'Persetujuan',
      'Lainnya',
    ])
    expect(within(bottomTabBar()).getByRole('link', { name: 'Beranda' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(bottomTabBar()).getByRole('link', { name: 'Absensi' })).not.toHaveAttribute(
      'aria-current',
    )
  })

  it('navigates with the bottom tab bar and moves the active state', async () => {
    const user = userEvent.setup()
    const { router } = renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    await user.click(within(bottomTabBar()).getByRole('link', { name: 'Persetujuan' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Persetujuan' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/df/approvals')
    expect(within(bottomTabBar()).getByRole('link', { name: 'Persetujuan' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(bottomTabBar()).getByRole('link', { name: 'Beranda' })).not.toHaveAttribute(
      'aria-current',
    )
  })

  it('shows the grouped, expanded sidebar on desktop and remembers when it is collapsed', async () => {
    setViewportWidth(1280)
    const user = userEvent.setup()
    renderRoute('/df/more')
    await screen.findByRole('heading', { level: 1, name: 'Lainnya' })

    expect(sidebar()).toHaveAttribute('data-expanded', 'true')
    expect(within(sidebar()).getByRole('list', { name: 'Menu utama' })).toBeInTheDocument()
    expect(within(sidebar()).getByRole('list', { name: 'Akun' })).toBeInTheDocument()
    expect(within(sidebar()).getByRole('link', { name: 'Lainnya' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    const toggle = within(sidebar()).getByRole('button', { name: 'Ciutkan menu' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await user.click(toggle)

    expect(sidebar()).toHaveAttribute('data-expanded', 'false')
    expect(window.localStorage.getItem('erp.sidebar.collapsed')).toBe('true')
    // The rail holds no toggle: it moves to the content header, next to the logo.
    expect(
      within(sidebar()).queryByRole('button', { name: /^(Perluas|Ciutkan) menu$/ }),
    ).not.toBeInTheDocument()
    const expand = railToggle()
    expect(expand).toHaveAttribute('aria-expanded', 'false')
    expect(expand).toHaveAttribute('aria-controls', toggle.getAttribute('aria-controls'))
    expect(document.getElementById(expand.getAttribute('aria-controls') ?? '')).toBe(
      within(sidebar()).getByRole('navigation', { name: 'Navigasi utama' }),
    )

    await user.click(expand)
    expect(sidebar()).toHaveAttribute('data-expanded', 'true')
    expect(window.localStorage.getItem('erp.sidebar.collapsed')).toBe('false')
    expect(screen.queryByRole('button', { name: 'Perluas menu' })).not.toBeInTheDocument()
  })

  it('shows the icon rail on tablet, which expands over the content and closes on Escape', async () => {
    setViewportWidth(800)
    const user = userEvent.setup()
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    expect(sidebar()).toHaveAttribute('data-expanded', 'false')
    await user.click(railToggle())
    expect(sidebar()).toHaveAttribute('data-expanded', 'true')
    expect(within(sidebar()).getByRole('button', { name: 'Ciutkan menu' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )

    await user.keyboard('{Escape}')
    expect(sidebar()).toHaveAttribute('data-expanded', 'false')
  })

  it('closes the expanded tablet rail after navigating', async () => {
    setViewportWidth(800)
    const user = userEvent.setup()
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    await user.click(railToggle())
    await user.click(within(sidebar()).getByRole('link', { name: 'Absensi' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Absensi' })).toBeVisible()
    await waitFor(() => expect(sidebar()).toHaveAttribute('data-expanded', 'false'))
  })

  it('offers a skip link as the first focusable element, which focuses the main content', async () => {
    const user = userEvent.setup()
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    await user.tab()
    const skipLink = screen.getByRole('link', { name: 'Lewati ke konten utama' })
    expect(skipLink).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(screen.getByRole('main')).toHaveFocus()
  })
})
