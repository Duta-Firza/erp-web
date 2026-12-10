import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// PLT-05: the global search, from the content header field, the phone's icon or ⌘K / Ctrl+K.

function isPhone(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) < 768
}

/** Opens the search the way a person does at this width, and returns its input. */
async function openSearch(page: Page) {
  if (isPhone(page)) {
    await page.getByRole('banner').getByRole('button', { name: 'Cari', exact: true }).click()
  } else {
    await page
      .getByRole('banner')
      .getByRole('button', { name: 'Cari menu, rekan, atau bantuan' })
      .click()
  }
  const input = page.getByRole('combobox', { name: 'Cari menu, rekan, atau bantuan' })
  await expect(input).toBeFocused()
  return input
}

test('the shortcut opens the search, and "cuti" then Enter opens Cuti', async ({ page }) => {
  test.skip(isPhone(page), 'the keyboard shortcut is for tablet and desktop')
  await page.goto('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()

  await page.keyboard.press('ControlOrMeta+K')
  const input = page.getByRole('combobox', { name: 'Cari menu, rekan, atau bantuan' })
  await expect(input).toBeFocused()
  // The main menu shows before anything is typed.
  await expect(page.getByRole('option', { name: 'Beranda', exact: true })).toBeVisible()

  await input.fill('cuti')
  await expect(page.getByRole('option').first()).toHaveAccessibleName('Cuti')
  await expect(page.getByRole('group', { name: 'Bantuan' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await input.press('Enter')

  await expect(page).toHaveURL('/df/leave')
  await expect(page.getByRole('heading', { level: 1, name: 'Cuti' })).toBeVisible()
  await expect(input).toBeHidden()

  // The shortcut opens it again, and closes it.
  await page.keyboard.press('ControlOrMeta+K')
  await expect(input).toBeFocused()
  await page.keyboard.press('ControlOrMeta+K')
  await expect(input).toBeHidden()
})

test('finds a colleague and opens their profile', async ({ page }) => {
  await page.goto('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()

  const input = await openSearch(page)
  await input.fill('siti')
  const people = page.getByRole('group', { name: 'Rekan kerja' })
  await people.getByRole('option', { name: /^Siti Rahma/ }).click()

  await expect(page).toHaveURL(/\/df\/directory\/[0-9a-f-]+$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Siti Rahma' })).toBeVisible()
})

test('"Lihat semua di Direktori" carries the query', async ({ page }) => {
  await page.goto('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()

  const input = await openSearch(page)
  await input.fill('siti')
  await page.getByRole('option', { name: 'Lihat semua di Direktori' }).click()

  await expect(page).toHaveURL('/df/directory?q=siti')
  await expect(page.getByRole('heading', { level: 1, name: 'Direktori' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('searchbox')).toHaveValue('siti')
})

test('shows BILO when nothing matches', async ({ page }) => {
  await page.goto('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()

  const input = await openSearch(page)
  await input.fill('zzqqx')
  await expect(page.getByRole('heading', { name: 'Hmm, belum ketemu “zzqqx”' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Buka Bantuan' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Buka Direktori' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('on phones the search is a full-screen sheet, closed with "Batal"', async ({ page }) => {
  test.skip(!isPhone(page), 'phones')
  await page.goto('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()

  const input = await openSearch(page)
  const sheet = page.getByRole('dialog', { name: 'Cari di BILO' })
  // It slides up: measure once it has arrived.
  await expect.poll(async () => (await sheet.boundingBox())?.y).toBe(0)
  expect((await sheet.boundingBox())?.height).toBe(page.viewportSize()?.height)
  await input.fill('absen')
  await expect(page.getByRole('option', { name: 'Absensi', exact: true })).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.getByRole('button', { name: 'Batal' }).click()
  await expect(input).toBeHidden()
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the open search meets WCAG AA in the ${colorScheme} theme`, async ({ page }) => {
    if (colorScheme === 'dark') {
      await page.addInitScript(() => window.localStorage.setItem('erp.theme', 'dark'))
    }
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.goto('/df')
    await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()

    const input = await openSearch(page)
    await input.fill('si')
    await expect(
      page.getByRole('group', { name: 'Rekan kerja' }).getByRole('option').first(),
    ).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    const summary = results.violations.map(
      (violation) =>
        `${violation.id}: ${violation.help}\n  ${violation.nodes
          .slice(0, 5)
          .map((node) => `${node.target.join(' ')} — ${node.failureSummary ?? ''}`)
          .join('\n  ')}`,
    )
    expect(summary, summary.join('\n\n')).toEqual([])
  })
}
