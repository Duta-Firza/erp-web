import type { Page } from '@playwright/test'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

const navLabels = ['Beranda', 'Absensi', 'Pengajuan', 'Persetujuan', 'Lainnya']

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

/** The user menu: at the end of the top app bar on phones and of the content header from 768 px. */
function userMenuButton(page: Page) {
  return page.getByRole('banner').getByRole('button', { name: 'Menu akun' })
}

/** Segmented controls use visually hidden radios: click the visible label, as a user does. */
async function chooseOption(page: Page, label: string) {
  await page.locator('label').filter({ hasText: label }).click()
}

test.describe('mobile shell (< 768px)', () => {
  test.beforeEach(({ page }) => {
    test.skip(viewportWidth(page) >= 768, 'mobile only')
  })

  test('has a top app bar and a bottom tab bar with 44px targets, and no sidebar', async ({
    page,
    api,
  }) => {
    // Siti works in DF ("Pengajuan") and approves there ("Persetujuan"): all five tabs.
    api.me = api.accounts['siti@example.test'] ?? null
    await page.goto('/df')
    const tabBar = page.getByRole('navigation', { name: 'Navigasi utama' })

    await expect(page.getByRole('banner')).toBeVisible()
    await expect(tabBar).toBeVisible()
    await expect(page.locator('aside')).toBeHidden()
    // "Persetujuan" may carry the waiting count ("1", ", 1 menunggu").
    await expect(tabBar.getByRole('link')).toHaveText(navLabels.map((label) => new RegExp(label)))

    const viewport = page.viewportSize()
    const bar = await tabBar.boundingBox()
    expect(bar && Math.round(bar.y + bar.height)).toBe(viewport?.height)
    for (const link of await tabBar.getByRole('link').all()) {
      const target = await link.boundingBox()
      expect(target?.height).toBeGreaterThanOrEqual(44)
      expect(target?.width).toBeGreaterThanOrEqual(44)
    }
  })

  test('navigates with the tab bar and marks the active tab', async ({ page }) => {
    await page.goto('/df')
    const tabBar = page.getByRole('navigation', { name: 'Navigasi utama' })

    await tabBar.getByRole('link', { name: 'Absensi' }).click()

    await expect(page).toHaveURL('/df/attendance')
    await expect(page.getByRole('heading', { level: 1, name: 'Absensi' })).toBeVisible()
    await expect(tabBar.getByRole('link', { name: 'Absensi' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  test('keeps the sticky action bar above the tab bar, and content clear of both', async ({
    page,
  }, testInfo) => {
    await page.goto('/dev/components')
    const tabBar = await page.getByRole('navigation', { name: 'Navigasi utama' }).boundingBox()
    if (!tabBar) throw new Error('the tab bar is not visible')
    const submit = page.getByRole('button', { name: 'Kirim pengajuan' })
    await expect(submit).toBeVisible()
    const actionBar = await submit.locator('..').boundingBox()

    expect(actionBar).not.toBeNull()
    expect(Math.round((actionBar?.y ?? 0) + (actionBar?.height ?? 0))).toBeLessThanOrEqual(
      Math.round(tabBar.y),
    )
    const paddingBottom = await page
      .getByRole('main')
      .evaluate((main) => Number.parseFloat(getComputedStyle(main).paddingBottom))
    expect(paddingBottom).toBeGreaterThanOrEqual(tabBar.height)

    await page.screenshot({
      path: `test-results/screenshots/${testInfo.project.name}/sticky-action-bar.png`,
    })
  })

  test('opens dialogs as bottom sheets', async ({ page }, testInfo) => {
    await page.goto('/dev/components')
    await page.getByRole('button', { name: 'Buka lembar' }).click()

    const sheet = page.getByRole('dialog', { name: 'Detail pengajuan' })
    await expect(sheet).toBeVisible()
    await page.waitForTimeout(300) // let the slide-in finish before measuring
    const bounds = await sheet.boundingBox()
    const viewport = page.viewportSize()
    expect(Math.round(bounds?.width ?? 0)).toBe(viewport?.width)
    expect(Math.round((bounds?.y ?? 0) + (bounds?.height ?? 0))).toBe(viewport?.height)
    await page.screenshot({
      path: `test-results/screenshots/${testInfo.project.name}/bottom-sheet.png`,
    })

    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
  })

  test('shows toasts at the top, below the app bar', async ({ page }) => {
    await page.goto('/dev/components')
    await page.getByRole('button', { name: 'Tampilkan notifikasi' }).click()

    const toast = page.getByText('Sip! Pengajuan berhasil dikirim.')
    await expect(toast).toBeVisible()
    const bounds = await toast.boundingBox()
    expect(bounds?.y ?? 1000).toBeLessThan(200)
  })
})

/**
 * The sidebar toggle starts the content header, right after the sidebar's edge, in the row of the
 * logo, whether the sidebar is open or the rail (owner decisions, 2026-12-09). It is a control, so
 * it never sits in the sidebar among the menu items.
 */
async function expectToggleInHeader(page: Page, name: 'Perluas menu' | 'Ciutkan menu') {
  const sidebar = page.locator('aside')
  await expect(sidebar.getByRole('button', { name })).toHaveCount(0)
  const toggle = await page.getByRole('banner').getByRole('button', { name }).boundingBox()
  const edge = (await sidebar.boundingBox())?.width ?? 0
  const logo = await sidebar.getByRole('button').first().boundingBox()
  expect(toggle).not.toBeNull()
  expect(logo).not.toBeNull()
  if (!toggle || !logo) return
  expect(toggle.x).toBeGreaterThanOrEqual(edge)
  expect(toggle.x).toBeLessThan(edge + 48)
  expect(toggle.y + toggle.height / 2).toBeCloseTo(logo.y + logo.height / 2, 0)
}

test.describe('tablet shell (768-1023px)', () => {
  test.beforeEach(({ page }) => {
    const width = viewportWidth(page)
    test.skip(width < 768 || width >= 1024, 'tablet only')
  })

  test('shows the icon rail, which expands over the content and closes on Escape', async ({
    page,
  }) => {
    await page.goto('/df')
    const rail = page.locator('aside')

    await expect(rail).toBeVisible()
    // One banner: the content header. The phone's top app bar is hidden.
    await expect(page.getByRole('banner')).toHaveCount(1)
    expect((await rail.boundingBox())?.width).toBe(72)
    const mainLeft = (await page.getByRole('main').boundingBox())?.x

    await expectToggleInHeader(page, 'Perluas menu')
    await page.getByRole('button', { name: 'Perluas menu' }).click()
    await expect(rail).toHaveAttribute('data-expanded', 'true')
    await expect.poll(async () => (await rail.boundingBox())?.width).toBe(256)
    // Over the content, not beside it.
    expect((await page.getByRole('main').boundingBox())?.x).toBe(mainLeft)
    // The drawer covers the content header, so it carries its own toggle beside the logo.
    await expect(rail.getByRole('button', { name: 'Ciutkan menu' })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(rail).toHaveAttribute('data-expanded', 'false')
  })

  test('navigates from the rail', async ({ page, api }) => {
    api.me = api.accounts['siti@example.test'] ?? null
    await page.goto('/df')
    await page.locator('aside').getByRole('link', { name: 'Pengajuan' }).click()

    await expect(page).toHaveURL('/df/requests')
    await expect(page.locator('aside').getByRole('link', { name: 'Pengajuan' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })
})

test.describe('desktop shell (>= 1024px)', () => {
  test.beforeEach(({ page }) => {
    test.skip(viewportWidth(page) < 1024, 'desktop only')
  })

  test('shows the grouped sidebar, which collapses to the rail and remembers it', async ({
    page,
  }) => {
    await page.goto('/df')
    const sidebar = page.locator('aside')

    await expect(sidebar).toBeVisible()
    await expect(sidebar.getByText('Menu utama')).toBeVisible()
    await expect(sidebar.getByText('Akun')).toBeVisible()
    expect((await sidebar.boundingBox())?.width).toBe(256)
    expect((await page.getByRole('main').boundingBox())?.x).toBe(256)

    await expectToggleInHeader(page, 'Ciutkan menu')
    await page.getByRole('button', { name: 'Ciutkan menu' }).click()
    await expect.poll(async () => (await sidebar.boundingBox())?.width).toBe(72)

    await page.reload()
    await expect(sidebar).toHaveAttribute('data-expanded', 'false')
    expect((await page.getByRole('main').boundingBox())?.x).toBe(72)

    await expectToggleInHeader(page, 'Perluas menu')
    await page.getByRole('button', { name: 'Perluas menu' }).click()
    await expect.poll(async () => (await sidebar.boundingBox())?.width).toBe(256)
  })

  test('opens dialogs centred and shows toasts at the bottom right', async ({ page }) => {
    await page.goto('/dev/components')
    await page.getByRole('button', { name: 'Buka lembar' }).click()

    const dialog = page.getByRole('dialog', { name: 'Detail pengajuan' })
    await expect(dialog).toBeVisible()
    await page.waitForTimeout(300)
    const bounds = await dialog.boundingBox()
    const viewport = page.viewportSize()
    const centreX = (bounds?.x ?? 0) + (bounds?.width ?? 0) / 2
    expect(Math.abs(centreX - (viewport?.width ?? 0) / 2)).toBeLessThan(2)
    expect((bounds?.y ?? 0) + (bounds?.height ?? 0)).toBeLessThan(viewport?.height ?? 0)
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Tampilkan notifikasi' }).click()
    const toast = await page.getByText('Sip! Pengajuan berhasil dikirim.').boundingBox()
    expect(toast?.y ?? 0).toBeGreaterThan((viewport?.height ?? 0) / 2)
    expect(toast?.x ?? 0).toBeGreaterThan((viewport?.width ?? 0) / 2)
  })
})

test('the keyboard reaches the skip link first and every nav item, with a visible focus ring', async ({
  page,
  api,
}) => {
  api.me = api.accounts['siti@example.test'] ?? null
  await page.goto('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()

  await page.keyboard.press('Tab')
  const skipLink = page.getByRole('link', { name: 'Lewati ke konten utama' })
  await expect(skipLink).toBeFocused()
  await expect(skipLink).toBeVisible()

  const reached = new Map<string, boolean>()
  for (let press = 0; press < 30 && reached.size < navLabels.length; press++) {
    await page.keyboard.press('Tab')
    const focused = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null
      if (!element?.closest('nav')) return null
      const style = getComputedStyle(element)
      const outlined = style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) >= 2
      return { label: element.textContent?.trim() ?? '', outlined }
    })
    // A link may carry a count after its label ("Persetujuan, 1 menunggu").
    const label = focused && navLabels.find((candidate) => focused.label.includes(candidate))
    if (focused && label) reached.set(label, focused.outlined)
  }

  expect([...reached.keys()].sort()).toEqual([...navLabels].sort())
  for (const [label, outlined] of reached) expect(outlined, `${label} focus ring`).toBe(true)
})

test('the skip link moves focus to the main content', async ({ page }) => {
  await page.goto('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')

  await expect(page.getByRole('main')).toBeFocused()
})

test.describe('theme', () => {
  test('starts light on a dark system, and "Mode gelap" switches it and persists', async ({
    page,
  }) => {
    test.skip(viewportWidth(page) >= 768, 'phones: from 768 px the theme button is in the header')
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/df')
    await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()
    await expect(page.locator('html')).not.toHaveClass(/dark/)

    await userMenuButton(page).click()
    await page.getByRole('menuitemcheckbox', { name: 'Mode gelap' }).click()
    await expect(page.locator('html')).toHaveClass(/dark/)
    // The menu stays open, with the switch on.
    await expect(page.getByRole('menuitemcheckbox', { name: 'Mode gelap' })).toBeChecked()

    await page.reload()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.goto('/account')
    await expect(page.getByRole('radio', { name: 'Gelap' })).toBeChecked()
  })

  test('"Sistem" in Akun saya follows the system', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/account')
    await expect(page.locator('html')).not.toHaveClass(/dark/)
    await expect(page.getByRole('radio', { name: 'Terang' })).toBeChecked()

    await chooseOption(page, 'Sistem')
    await expect(page.locator('html')).toHaveClass(/dark/)

    await page.reload()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await expect(page.getByRole('radio', { name: 'Sistem' })).toBeChecked()
  })

  test('applies the saved theme before the app runs (no flash)', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('erp.theme', 'dark'))
    // Block the app bundle: only index.html, the stylesheet and theme-init.js load.
    await page.route(/\/assets\/.*\.js$/, (route) => route.abort())

    await page.goto('/df')

    await expect(page.locator('html')).toHaveClass(/dark/)
    const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    expect(background).not.toBe('rgb(255, 255, 255)')
  })
})

test('keeps the content header at the top while the page scrolls, with the user menu at its end', async ({
  page,
}) => {
  test.skip(viewportWidth(page) < 768, 'tablet and desktop')
  await page.goto('/dev/brand')
  await expect(page.getByRole('heading', { level: 1, name: 'Panduan merek' })).toBeVisible()
  const header = page.getByRole('banner')

  // The bell and then the user menu end it, at the top right, with the name and the roles.
  const menu = await userMenuButton(page).boundingBox()
  const width = viewportWidth(page)
  expect(menu && menu.x + menu.width).toBeGreaterThan(width - 40)
  expect(menu?.y).toBeLessThan(56)
  await expect(userMenuButton(page)).toContainText('Admin Grup')
  await expect(userMenuButton(page)).toContainText('Super Admin Grup')
  await expect(page.locator('aside').getByRole('button', { name: 'Menu akun' })).toHaveCount(0)

  await page.mouse.move(width / 2, 400)
  await page.mouse.wheel(0, 1500)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500)
  expect((await header.boundingBox())?.y).toBe(0)
  await expect(header.getByRole('button', { name: /^(Perluas|Ciutkan) menu$/ })).toBeInViewport()
  await expect(userMenuButton(page)).toBeInViewport()
})

test('keeps sticky section menus below the content header', async ({ page }) => {
  test.skip(viewportWidth(page) < 1024, 'the section menu shows from 1024 px')
  // A short window, so the page scrolls well past the menu.
  await page.setViewportSize({ width: viewportWidth(page), height: 480 })
  await page.goto('/df/settings/general')
  await expect(page.getByRole('heading', { level: 1, name: 'Pengaturan perusahaan' })).toBeVisible()
  const menu = page.getByRole('navigation', { name: 'Bagian pengaturan' }).getByRole('list')
  await expect(menu).toBeVisible()
  await expect(page.getByRole('button', { name: 'Simpan' })).toBeVisible()

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200)
  const header = await page.getByRole('banner').boundingBox()
  const box = await menu.boundingBox()
  // 32 px under the header, not behind it.
  expect(box && header && box.y - (header.y + header.height)).toBeCloseTo(32, 0)
})

test('the phone user menu switches the language too, and stays open', async ({ page, api }) => {
  test.skip(viewportWidth(page) >= 768, 'phones')
  await page.goto('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()

  await userMenuButton(page).click()
  const languages = page.getByRole('group', { name: 'Bahasa' })
  await expect(languages.getByRole('menuitemradio', { name: 'Bahasa Indonesia' })).toBeChecked()
  await expect(page.getByRole('menuitem', { name: 'Pengaturan notifikasi' })).toBeVisible()
  await languages.getByRole('menuitemradio', { name: 'English' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible()
  expect(api.requestsTo('PATCH', '/api/v1/me').at(-1)?.body).toEqual({ locale: 'en' })
  await expect(page.getByRole('menuitemradio', { name: 'English' })).toBeChecked()
  await expect(page.getByRole('menuitemcheckbox', { name: 'Dark mode' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('switches the theme and the language from the content header', async ({ page, api }) => {
  test.skip(viewportWidth(page) < 768, 'tablet and desktop')
  await page.goto('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()
  const header = page.getByRole('banner')

  await header.getByRole('button', { name: 'Ganti ke mode gelap' }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await header.getByRole('button', { name: 'Ganti ke mode terang' }).click()
  await expect(page.locator('html')).not.toHaveClass(/dark/)
  expect(await page.evaluate(() => window.localStorage.getItem('erp.theme'))).toBe('light')

  // The language is the account's (PATCH /me), as in Akun saya.
  await header.getByRole('button', { name: 'Bahasa: ID' }).click()
  await page.getByRole('menuitemradio', { name: 'English' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible()
  expect(api.requestsTo('PATCH', '/api/v1/me').at(-1)?.body).toEqual({ locale: 'en' })
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(header.getByRole('button', { name: 'Language: EN' })).toBeVisible()

  // The user menu beside them leaves both out.
  await header.getByRole('button', { name: /^Account menu/ }).click()
  await expect(page.getByRole('menuitem', { name: 'My account' })).toBeVisible()
  await expect(page.getByRole('menuitemcheckbox')).toHaveCount(0)
  await expect(page.getByRole('menuitemradio')).toHaveCount(0)
})

test('cuts a long name and long roles in the header with "…"', async ({ page, api }) => {
  test.skip(viewportWidth(page) < 768, 'tablet and desktop')
  if (api.me) {
    api.me.user = {
      ...api.me.user,
      fullName: 'Raden Mas Muhammad Abdurrahman Wicaksono Prawirodirjo',
    }
  }
  await page.goto('/df')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  const profile = userMenuButton(page)
  await expect(profile).toContainText('Raden Mas')
  expect((await profile.boundingBox())?.width).toBeLessThanOrEqual(240)
  const name = profile.getByText('Raden Mas Muhammad Abdurrahman Wicaksono Prawirodirjo')
  expect(await name.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true)
  expect(await name.evaluate((element) => getComputedStyle(element).textOverflow)).toBe('ellipsis')
  await expectNoHorizontalOverflow(page)
})

test('prints only the page content, without the navigation', async ({ page }) => {
  await page.goto('/dev/brand')
  await expect(page.getByRole('heading', { level: 1, name: 'Panduan merek' })).toBeVisible()

  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('aside')).toBeHidden()
  await expect(page.getByRole('banner')).toBeHidden()
  for (const nav of await page.getByRole('navigation', { name: 'Navigasi utama' }).all()) {
    await expect(nav).toBeHidden()
  }
  await expect(page.getByRole('button', { name: /^(Perluas|Ciutkan) menu$/ })).toBeHidden()
  const bells = await page.getByLabel(/^Notifikasi/).all()
  expect(bells.length).toBeGreaterThan(0)
  for (const bell of bells) await expect(bell).toBeHidden()
  // The content takes the whole page: no room kept for the rail, the sidebar or the tab bar.
  const main = await page.getByRole('main').boundingBox()
  expect(main?.x).toBe(0)
  expect(main?.width).toBe(page.viewportSize()?.width)
})

test('shows the offline banner while the network is down', async ({ page, context }) => {
  await page.goto('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()

  await context.setOffline(true)
  await expect(page.getByText('Kamu sedang offline')).toBeVisible()

  await context.setOffline(false)
  await expect(page.getByText('Kamu sedang offline')).toBeHidden()
})
