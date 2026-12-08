import type { Page } from '@playwright/test'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// OPS-06: "Bantuan", the guides with search, the "?" of a page, the install guide and offline use.

function forYou(page: Page) {
  return page.getByRole('region', { name: 'Untuk kamu' })
}

test('an employee sees the employee topics first, a group admin the admin topics too', async ({
  page,
  api,
}) => {
  api.me = api.accounts['dewi@example.test'] ?? null
  await page.goto('/help')
  await expect(page.getByRole('heading', { level: 1, name: 'Bantuan' })).toBeVisible()
  await expect(forYou(page)).toContainText('Absensi')
  await expect(forYou(page)).toContainText('Akun dan keamanan')
  await expect(forYou(page)).not.toContainText('Admin grup')
  await expect(forYou(page)).not.toContainText('Admin perusahaan')
  // Every topic stays open to everyone.
  await expect(page.getByRole('region', { name: 'Semua topik' })).toContainText('Admin grup')
  await expectNoHorizontalOverflow(page)

  api.me = api.accounts['admin@example.test'] ?? api.me
  await page.goto('/help')
  await expect(forYou(page)).toContainText('Admin grup')
})

test('the search lists matching guides as you type, or says nothing matched', async ({ page }) => {
  await page.goto('/help')
  const search = page.getByRole('searchbox', { name: 'Cari bantuan' })

  await search.fill('a')
  await expect(page.getByText('Ketik minimal 2 huruf untuk mencari.')).toBeVisible()

  await search.fill('absen masuk')
  const first = page.getByRole('link').filter({ hasText: 'Absen masuk dan pulang' }).first()
  await expect(first).toBeVisible()
  await expect(page).toHaveURL(/\?q=absen/)

  await search.fill('zzqqxx')
  await expect(
    page.getByText('Hmm, belum ketemu artikel yang cocok. Coba kata kunci lain, yuk.'),
  ).toBeVisible()

  await search.fill('absen masuk')
  await first.click()
  await expect(
    page.getByRole('heading', { level: 1, name: 'Absen masuk dan pulang' }),
  ).toBeVisible()
})

test('an article shows numbered steps with hints that look like the real controls', async ({
  page,
}) => {
  await page.goto('/help/clock-in-out')
  const steps = page.getByRole('main').getByRole('list').first()
  await expect(steps.getByRole('listitem').first()).toBeVisible()
  // The clock button's real label, as a look-alike chip.
  await expect(
    page.getByRole('main').getByText('Absen Masuk', { exact: true }).first(),
  ).toBeVisible()
  await expect(page.getByRole('region', { name: 'Artikel terkait' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('the "?" of a page opens its guide over the page and keeps a form in progress', async ({
  page,
  api,
}) => {
  api.me = api.accounts['dewi@example.test'] ?? null
  await page.goto('/df/attendance/corrections/new')
  await expect(page.getByRole('heading', { level: 1, name: 'Ajukan koreksi' })).toBeVisible()
  const date = page.getByLabel(/Tanggal/)
  await date.fill('2026-12-01')

  await page.getByRole('button', { name: 'Bantuan untuk halaman ini' }).click()
  const sheet = page.getByRole('dialog', { name: 'Mengajukan koreksi absensi' })
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole('link', { name: 'Buka di Bantuan' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()

  await expect(date).toHaveValue('2026-12-01')
  await expect(page).toHaveURL(/\/df\/attendance\/corrections\/new/)
})

test('the install guide opens on a platform tab and offers the browser prompt', async ({
  page,
}) => {
  await page.goto('/help/install-app')
  const devices = page.getByRole('group', { name: 'Perangkat' })
  await expect(devices).toBeVisible()
  await devices.locator('label').filter({ hasText: 'iPhone/iPad' }).click()
  await expect(page.getByRole('main')).toContainText('Tambahkan ke Layar Utama')

  // A browser that offers installation (Chromium's beforeinstallprompt).
  await page.evaluate(() => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: () => Promise.resolve(),
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    })
    window.dispatchEvent(event)
  })
  await page.getByRole('button', { name: 'Pasang sekarang' }).click()
  await expect(page.getByText('Sip! BILO sedang dipasang di perangkatmu.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pasang sekarang' })).toBeHidden()
})

test('Bantuan keeps working offline after the first load', async ({ page, context }) => {
  await page.goto('/help/clock-in-out')
  await expect(
    page.getByRole('heading', { level: 1, name: 'Absen masuk dan pulang' }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Bantuan' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Bantuan' })).toBeVisible()

  await context.setOffline(true)
  await page.getByRole('searchbox', { name: 'Cari bantuan' }).fill('offline')
  await page.getByRole('link').filter({ hasText: 'Absen saat offline' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Absen saat offline' })).toBeVisible()
  await context.setOffline(false)
})

test('Bantuan is in the user menu and on the More page', async ({ page }, testInfo) => {
  await page.goto('/df/more')
  if (testInfo.project.name === 'mobile-360') {
    await page.getByRole('link', { name: /^Bantuan/ }).click()
  } else {
    await page
      .locator('aside')
      .getByRole('button', { name: /Menu akun|Admin Grup/ })
      .click()
    await page.getByRole('menuitem', { name: 'Bantuan' }).click()
  }
  await expect(page).toHaveURL('/help')
  await expect(page.getByRole('heading', { level: 1, name: 'Bantuan' })).toBeVisible()
})
