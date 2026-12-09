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

/** The content header (tablet, desktop). jsdom applies no CSS, so the top app bar is a banner too. */
function contentHeader() {
  const header = screen.getAllByRole('banner').at(-1)
  if (!header) throw new Error('content header not found')
  return header
}

/** The sidebar toggle starts the content header, outside the sidebar. */
function headerToggle(name: 'Perluas menu' | 'Ciutkan menu') {
  const toggle = within(contentHeader()).getByRole('button', { name })
  expect(within(contentHeader()).getAllByRole('button')[0]).toBe(toggle)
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

    // The sidebar holds the logo and the menu. The toggle, the bell and the user menu are in the
    // content header, and the toggle stays in the same place, open or collapsed.
    expect(
      within(sidebar()).queryByRole('button', { name: /^(Perluas menu|Ciutkan menu|Menu akun)$/ }),
    ).not.toBeInTheDocument()
    expect(within(contentHeader()).getAllByRole('button').at(-1)).toHaveAccessibleName(/^Menu akun/)

    const toggle = headerToggle('Ciutkan menu')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById(toggle.getAttribute('aria-controls') ?? '')).toBe(
      within(sidebar()).getByRole('navigation', { name: 'Navigasi utama' }),
    )
    await user.click(toggle)

    expect(sidebar()).toHaveAttribute('data-expanded', 'false')
    expect(window.localStorage.getItem('erp.sidebar.collapsed')).toBe('true')
    const expand = headerToggle('Perluas menu')
    expect(expand).toHaveAttribute('aria-expanded', 'false')
    expect(expand).toHaveAttribute('aria-controls', toggle.getAttribute('aria-controls'))

    await user.click(expand)
    expect(sidebar()).toHaveAttribute('data-expanded', 'true')
    expect(window.localStorage.getItem('erp.sidebar.collapsed')).toBe('false')
  })

  it('shows the icon rail on tablet, which expands over the content and closes on Escape', async () => {
    setViewportWidth(800)
    const user = userEvent.setup()
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    expect(sidebar()).toHaveAttribute('data-expanded', 'false')
    await user.click(headerToggle('Perluas menu'))
    expect(sidebar()).toHaveAttribute('data-expanded', 'true')
    // The drawer covers the content header, so it carries its own toggle.
    expect(within(sidebar()).getByRole('button', { name: 'Ciutkan menu' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(
      within(contentHeader()).queryByRole('button', { name: /^(Perluas|Ciutkan) menu$/ }),
    ).not.toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(sidebar()).toHaveAttribute('data-expanded', 'false')
  })

  it('closes the expanded tablet rail after navigating', async () => {
    setViewportWidth(800)
    const user = userEvent.setup()
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    await user.click(headerToggle('Perluas menu'))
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
