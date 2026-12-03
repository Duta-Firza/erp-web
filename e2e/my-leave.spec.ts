import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { leaveTypeIds } from '../src/test/fixtures/leave'
import { dewiOnLeave, sitiHalfDay } from '../src/test/fixtures/leave-mine'
import { jakartaToday } from './support/mock-days'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// LEV-06 and LEV-07: "Cuti saya" and the team leave calendar. Dewi (DF) reports to Siti, who
// reports to Andi.

function width(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(results.violations.map((violation) => violation.id)).toEqual([])
}

test('Dewi sees 7 days available with 2 pending and opens the ledger', async ({ page, api }) => {
  api.me = api.accounts['dewi@example.test'] ?? null
  await page.goto('/df')
  const home = page.getByRole('region', { name: 'Cuti' })
  await expect(home).toContainText('7 hari tersedia')
  await expect(home).toContainText('2 hari menunggu persetujuan')
  await home.getByRole('link', { name: 'Lihat cuti saya' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Cuti' })).toBeVisible()
  const balances = page.getByRole('region', { name: 'Saldo cuti' })
  const card = balances.getByRole('link', { name: /Cuti tahunan/ })
  await expect(card).toContainText('7 hari tersedia')
  await expect(card).toContainText('Saldo 9 · Menunggu 2')
  await expect(
    page.getByRole(width(page) >= 1024 ? 'table' : 'list', { name: 'Daftar pengajuan cuti' }),
  ).toContainText('Cuti tahunan')
  await expectNoHorizontalOverflow(page)
  await expectAccessible(page)

  await card.click()
  await expect(page).toHaveURL(new RegExp(`/df/leave/balances/${leaveTypeIds.annual}`))
  await expect(page.getByRole('heading', { level: 1, name: 'Cuti tahunan' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Ringkasan tahun cuti' })).toContainText('Terbawa')
  await expect(
    page.getByRole(width(page) >= 1024 ? 'table' : 'region', { name: 'Mutasi saldo' }),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await expectAccessible(page)
})

test('"Cuti" is reached from "Pengajuan" and "Lainnya" on phones', async ({ page, api }) => {
  api.me = api.accounts['dewi@example.test'] ?? null
  await page.goto('/df/requests')
  await page.getByRole('link', { name: 'Saldo dan riwayat cuti' }).click()
  await expect(page).toHaveURL(/\/df\/leave$/)
  if (width(page) < 768) {
    await page.goto('/df/more')
    await page.getByRole('link', { name: /^Cuti/ }).click()
    await expect(page).toHaveURL(/\/df\/leave$/)
  } else {
    await expect(
      page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('link', { name: 'Cuti' }),
    ).toBeVisible()
  }
})

test('offline, the last data stays and "Ajukan cuti" is disabled', async ({
  page,
  api,
  context,
}) => {
  api.me = api.accounts['dewi@example.test'] ?? null
  await page.goto('/df/leave')
  await expect(page.getByRole('region', { name: 'Saldo cuti' })).toContainText('7 hari tersedia')
  await context.setOffline(true)
  await expect(page.getByText(/Pengajuan cuti memerlukan koneksi internet\./)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ajukan cuti' }).first()).toBeDisabled()
  await expect(page.getByRole('region', { name: 'Saldo cuti' })).toContainText('7 hari tersedia')
  await context.setOffline(false)
})

test('a member without an employment sees the empty state', async ({ page, api }) => {
  // Siti is Company Admin of DF18, without an employment there.
  api.me = api.accounts['siti@example.test'] ?? null
  await page.goto('/df18/leave')
  await expect(
    page.getByText('Anda belum terdaftar sebagai pegawai di perusahaan ini.'),
  ).toBeVisible()
})

test("Andi sees Siti's pending half day this week, adds Dewi, then switches to the month", async ({
  page,
  api,
}) => {
  api.me = api.accounts['andi@example.test'] ?? null
  const today = jakartaToday()
  api.calendarLeaves = [sitiHalfDay(today), dewiOnLeave(today)]
  await page.goto('/df/leave')
  await page
    .getByRole('navigation', { name: 'Bagian cuti' })
    .getByRole('link', { name: 'Tim' })
    .click()
  await expect(page).toHaveURL(/\/df\/leave\/team/)

  if (width(page) >= 768) {
    const grid = page.getByRole('table', { name: 'Cuti minggu ini' })
    await expect(grid).toContainText('Siti Rahma')
    await expect(grid).not.toContainText('Dewi Lestari')
  } else {
    const people = page.getByRole('region', { name: /^Yang cuti pada/ })
    await expect(people).toContainText('Siti Rahma')
    await expect(people).toContainText('½ pagi')
    await expect(people).toContainText('Menunggu')
  }
  await expectNoHorizontalOverflow(page)
  await expectAccessible(page)

  await page.getByLabel('Cakupan').selectOption('all')
  await expect(
    width(page) >= 768
      ? page.getByRole('table', { name: 'Cuti minggu ini' })
      : page.getByRole('region', { name: /^Yang cuti pada/ }),
  ).toContainText('Dewi Lestari')

  await page
    .locator('label')
    .filter({ hasText: /^Bulan$/ })
    .click()
  await expect(page.getByRole('list', { name: /^Kalender / })).toBeVisible()
  await expect(page.getByRole('region', { name: /^Yang cuti pada/ })).toContainText('Dewi Lestari')
  await expectNoHorizontalOverflow(page)
  await expectAccessible(page)
})
