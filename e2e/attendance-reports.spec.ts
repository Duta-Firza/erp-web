import type { Page } from '@playwright/test'
import { departmentIds } from '../src/test/fixtures/departments'
import { latestIncompleteDay } from './support/incomplete-day'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// ATT-10: attendance reports, as the Group Super Admin (every permission in DF).

function isDesktop(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) >= 1024
}

function rows(page: Page, name: string) {
  return isDesktop(page) ? page.getByRole('table', { name }) : page.getByRole('list', { name })
}

test('an HR Admin filters the recap by department and exports XLSX', async ({ page, api }) => {
  await page.goto('/df/attendance')
  await page
    .getByRole('navigation', { name: 'Bagian absensi' })
    .getByRole('link', { name: 'Laporan' })
    .click()
  await expect(rows(page, 'Rekap per pegawai')).toContainText('Andi Wijaya')

  if (isDesktop(page)) {
    await page.getByLabel('Departemen').selectOption(departmentIds.accounting)
  } else {
    await page.getByRole('button', { name: /^Filter/ }).click()
    const sheet = page.getByRole('dialog', { name: 'Filter' })
    await sheet.getByLabel('Departemen').selectOption(departmentIds.accounting)
    await sheet.getByRole('button', { name: 'Terapkan' }).click()
  }
  await expect(rows(page, 'Rekap per pegawai')).not.toContainText('Andi Wijaya')
  await expect(rows(page, 'Rekap per pegawai')).toContainText('Dewi Lestari')
  await expectNoHorizontalOverflow(page)

  const download = page.waitForEvent('download')
  if (isDesktop(page)) {
    await page.getByRole('button', { name: 'Ekspor' }).click()
    await page.getByRole('menuitem', { name: 'Excel (XLSX)' }).click()
  } else {
    await page.getByRole('button', { name: 'Ekspor' }).click()
    await page
      .getByRole('dialog', { name: 'Ekspor laporan' })
      .getByRole('button', { name: 'Excel (XLSX)' })
      .click()
  }
  expect((await download).suggestedFilename()).toMatch(/^absensi-rekap-DF-\d{4}-\d{2}\.xlsx$/)
  const [exported] = api.requests.filter((entry) => entry.path.endsWith('/recap/export'))
  expect(exported?.search).toContain(`departmentId=${departmentIds.accounting}`)
  expect(exported?.search).toContain('format=xlsx')
})

test('the daily view shows an incomplete day', async ({ page }) => {
  const { from, to } = latestIncompleteDay()
  await page.goto(`/df/attendance/reports?view=daily&from=${from}&to=${to}&status=incomplete`)
  const daily = rows(page, 'Absensi harian')
  await expect(daily).toContainText('Dewi Lestari')
  await expect(daily.getByText('Tidak lengkap').first()).toBeVisible()
  await expect(daily.getByRole('button', { name: 'Catat absen pulang' }).first()).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('the events view shows places and flags, and a too-large export asks for less', async ({
  page,
  api,
}) => {
  const { from, to } = latestIncompleteDay()
  await page.goto(`/df/attendance/reports?view=events&from=${from}&to=${to}&flags=outside_location`)
  const events = rows(page, 'Kejadian absen')
  await expect(events).toContainText('Jl. HR Rasuna Said')
  await expect(events.getByText('Di luar lokasi', { exact: true }).first()).toBeVisible()
  await expectNoHorizontalOverflow(page)

  api.exportTooLarge = true
  await page.getByRole('button', { name: 'Ekspor' }).click()
  if (isDesktop(page)) await page.getByRole('menuitem', { name: 'CSV' }).click()
  else
    await page
      .getByRole('dialog', { name: 'Ekspor laporan' })
      .getByRole('button', { name: 'CSV' })
      .click()
  await expect(
    page.getByText(
      'Ekspor ini berisi 123.456 baris, lebih dari batas 100.000 baris. Pilih periode yang lebih pendek.',
    ),
  ).toBeVisible()
})

test('an employee has no "Laporan"', async ({ page, api }) => {
  api.me = api.accounts['dewi@example.test'] ?? null
  await page.goto('/df/attendance')
  await expect(page.getByRole('heading', { level: 1, name: 'Absensi' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Laporan' })).toHaveCount(0)
})
