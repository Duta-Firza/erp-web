import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// ATT-08: my attendance by month, as Dewi (a DF employee).

function width(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

function monthName(offset: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
  const [year, month] = today.split('-').map(Number)
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year ?? 2000, (month ?? 1) - 1 + offset, 1)))
}

test.beforeEach(({ api }) => {
  api.me = api.accounts['dewi@example.test'] ?? null
})

test('browses months and switches between the calendar and the list', async ({ page }) => {
  await page.goto('/df/attendance')
  await expect(page.getByRole('list', { name: `Kalender ${monthName(0)}` })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Ringkasan bulan ini' })).toContainText(
    'Total jam kerja',
  )
  await expect(page.getByRole('button', { name: 'Bulan berikutnya' })).toBeDisabled()

  await page.getByRole('button', { name: 'Bulan sebelumnya' }).click()
  await expect(page.getByRole('list', { name: `Kalender ${monthName(-1)}` })).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.locator('label').filter({ hasText: 'Daftar' }).click()
  if (width(page) >= 1024) {
    await expect(page.getByRole('table')).toContainText('Terlambat 12 mnt')
  } else {
    await expect(page.getByRole('list', { name: 'Daftar hari' })).toContainText('Terlambat 12 mnt')
  }
  await expectNoHorizontalOverflow(page)

  // The choice is remembered on this device.
  await page.reload()
  await expect(page.locator('label').filter({ hasText: 'Daftar' }).locator('input')).toBeChecked()
})

test('opens a day with an outside clock event and its note', async ({ page }) => {
  await page.goto('/df/attendance')
  await page.getByRole('button', { name: 'Bulan sebelumnya' }).click()
  await page
    .getByRole('list', { name: `Kalender ${monthName(-1)}` })
    .getByRole('button', { name: /^\w+, 2 \w+ \d{4}/ })
    .click()

  const detail =
    width(page) >= 768
      ? page.getByRole('complementary', { name: 'Detail hari' })
      : page.getByRole('dialog')
  await expect(
    detail.getByText(/Di luar lokasi kerja · 3,1 km dari Kantor Pusat Jakarta/),
  ).toBeVisible()
  await expect(detail.getByText('Catatan: Kunjungan ke klien di Kuningan')).toBeVisible()
  await expect(detail.getByText('Di luar lokasi', { exact: true })).toBeVisible()
  // ATT-05: the address under the place, with the provider attribution.
  await expect(
    detail.getByText('Jl. HR Rasuna Said, Kuningan Timur, Setiabudi, Jakarta Selatan'),
  ).toBeVisible()
  await expect(detail.getByText('Powered by Geoapify · © OpenStreetMap contributors')).toBeVisible()
  await expect(detail.getByRole('region', { name: 'Peta lokasi absen hari ini' })).toBeVisible()
  await expectNoHorizontalOverflow(page)

  // The open day (sheet or panel) meets WCAG AA too.
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(results.violations.map((violation) => violation.id)).toEqual([])
})

test('a member without an employment sees the empty state', async ({ page, api }) => {
  // Siti is Company Admin of DF18 with no employment there.
  api.me = api.accounts['siti@example.test'] ?? null
  await page.goto('/df18/attendance')
  await expect(
    page.getByText('Kamu belum terdaftar sebagai pegawai di perusahaan ini.'),
  ).toBeVisible()
})
