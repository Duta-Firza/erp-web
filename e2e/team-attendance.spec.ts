import type { Page } from '@playwright/test'
import { departmentIds } from '../src/test/fixtures/departments'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// ATT-09: team attendance. Andi (a DF manager) has Siti as a direct report, and Dewi below her.

function wide(page: Page, from: number): boolean {
  return (page.viewportSize()?.width ?? 0) >= from
}

function people(page: Page) {
  return wide(page, 1024)
    ? page.getByRole('table')
    : page.getByRole('list', { name: 'Orang dalam cakupan' })
}

test('Andi sees his team today and filters it with the count tiles', async ({ page, api }) => {
  api.me = api.accounts['andi@example.test'] ?? null
  await page.goto('/df/attendance')
  await page
    .getByRole('navigation', { name: 'Bagian absensi' })
    .getByRole('link', { name: 'Tim' })
    .click()
  await expect(page).toHaveURL(/\/df\/attendance\/team/)
  await expect(people(page)).toContainText('Siti Rahma')
  await expect(people(page)).not.toContainText('Dewi Lestari')

  await page.locator('label').filter({ hasText: 'Semua bawahan' }).click()
  await expect(people(page)).toContainText('Dewi Lestari')
  await expect(people(page)).toContainText(
    'Di luar lokasi kerja · 3,1 km dari Kantor Pusat Jakarta · Jl. HR Rasuna Said',
  )

  const late = page.getByRole('button', { name: /^Terlambat 1$/ })
  await late.click()
  await expect(late).toHaveAttribute('aria-pressed', 'true')
  await expect(people(page)).toContainText('Dewi Lestari')
  await expect(people(page)).not.toContainText('Siti Rahma')
  await expect(page).toHaveURL(/status=late/)
  await expectNoHorizontalOverflow(page)
})

test('the map shows the latest clock events of the team', async ({ page, api }) => {
  api.me = api.accounts['andi@example.test'] ?? null
  await page.goto('/df/attendance/team?scope=all')
  if (!wide(page, 768)) await page.locator('label').filter({ hasText: 'Peta' }).click()
  const map = page.getByRole('region', { name: 'Peta absen terakhir tim' })
  await expect(map).toBeVisible()
  await expect(map.locator('.location-marker')).toHaveCount(2)
  const onMap = page.getByRole('list', { name: 'Orang di peta' })
  await expect(onMap.getByRole('listitem')).toHaveCount(2)
  await expect(onMap).toContainText('Dewi Lestari')
  await expectNoHorizontalOverflow(page)
})

test("opens Dewi's day from the team and returns to the same view", async ({ page, api }) => {
  api.me = api.accounts['andi@example.test'] ?? null
  await page.goto('/df/attendance/team?scope=all')
  await people(page)
    .getByRole('link', { name: /Dewi Lestari/ })
    .click()
  // The person's day opens at once: a sheet on phones, a side panel from tablets. What the day
  // holds depends on today's date, so only its events section is checked here.
  const detail = wide(page, 768)
    ? page.getByRole('complementary', { name: 'Detail hari' })
    : page.getByRole('dialog')
  await expect(detail.getByRole('region', { name: 'Absen pada hari ini' })).toBeVisible()
  if (!wide(page, 768)) await detail.getByRole('button', { name: 'Tutup' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Dewi Lestari' })).toBeVisible()

  await page.getByRole('button', { name: 'Bulan sebelumnya' }).click()
  await page.getByRole('button', { name: /^\w+, 2 \w+ \d{4}/ }).click()
  await expect(detail.getByText('Catatan: Kunjungan ke klien di Kuningan')).toBeVisible()
  await expectNoHorizontalOverflow(page)
  if (!wide(page, 768)) await detail.getByRole('button', { name: 'Tutup' }).click()

  await page.getByRole('link', { name: 'Kembali ke tim' }).click()
  await expect(page).toHaveURL(/scope=all/)
  await expect(people(page)).toContainText('Dewi Lestari')
})

test('a manager cannot open someone outside the team', async ({ page, api }) => {
  api.me = api.accounts['dewi@example.test'] ?? null
  await page.goto('/df/attendance/team/01938000-0000-7000-8000-0000000040a1')
  await expect(page.getByText('Pegawai ini tidak ada dalam cakupan Anda.')).toBeVisible()
})

test('an HR Admin uses the company scope with a department filter', async ({ page, api }) => {
  api.me = api.accounts['siti@example.test'] ?? null
  await page.goto('/df/attendance/team?scope=company')
  await expect(people(page)).toContainText('Andi Wijaya')

  const pending = page.getByRole('button', { name: /^Belum absen 1$/ })
  await pending.click()
  await expect(people(page)).toContainText('Andi Wijaya')
  await expect(people(page)).not.toContainText('Siti Rahma')
  await pending.click()

  await page.getByLabel('Departemen').selectOption(departmentIds.accounting)
  await expect(people(page)).toContainText('Dewi Lestari')
  await expect(people(page)).not.toContainText('Andi Wijaya')
  const last = api.requests.filter((entry) => entry.path === '/api/v1/attendance/team').at(-1)
  expect(last?.search).toContain(`departmentId=${departmentIds.accounting}`)
})
