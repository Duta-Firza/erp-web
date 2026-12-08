import type { Page } from '@playwright/test'
import { ids } from '../src/test/fixtures'
import { expect, test } from './support/test'

// PLT-01: the company and group audit log viewers.

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

test('a super admin edits a company and finds the change in the group audit log', async ({
  page,
}) => {
  await page.goto(`/group/companies/${ids.df18}`)
  if (viewportWidth(page) < 768) {
    await page.getByRole('button', { name: 'Tindakan lainnya' }).click()
    await page.getByRole('menuitem', { name: 'Ubah' }).click()
  } else {
    await page.getByRole('button', { name: 'Ubah', exact: true }).click()
  }
  const form = page.getByRole('dialog', { name: 'Ubah Duta Firza 18' })
  await form.getByLabel(/^Nama tampilan/).fill('DF Delapan Belas')
  await form.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Perubahan sudah disimpan.')).toBeVisible()

  await page.goto('/group/audit')
  await expect(page.getByRole('heading', { level: 1, name: 'Log audit grup' })).toBeVisible()
  const newest =
    viewportWidth(page) < 1024
      ? page.getByRole('list', { name: 'Entri audit' }).getByRole('button').first()
      : page.getByRole('table').getByRole('button').first()
  await expect(newest).toContainText(/Admin Grup mengubah perusahaan|\d/)
  await newest.click()

  await expect(page.getByRole('heading', { name: 'Detail entri' })).toBeVisible()
  const changes = page.getByRole('heading', { name: 'Perubahan' }).locator('..')
  await expect(changes.getByText('Nama tampilan')).toBeVisible()
  await expect(changes.getByText('Duta Firza 18', { exact: true })).toBeVisible()
  await expect(changes.getByText('DF Delapan Belas', { exact: true })).toBeVisible()
  await expect(page.getByText(/Zona waktumu: Asia\/Jakarta/)).toBeVisible()
})

test('a Company Admin reads the company audit log and opens an entry', async ({ page, api }) => {
  // Siti is Company Admin of DF18 (platform.audit_log.read there).
  api.me = api.accounts['siti@example.test'] ?? null
  await page.goto('/df18/settings/audit')
  await expect(page.getByRole('heading', { level: 1, name: 'Log audit' })).toBeVisible()
  // Only DF18's entries: not the group-level settings change.
  await expect(page.getByText(/pengaturan grup/)).toHaveCount(0)

  if (viewportWidth(page) < 1024) {
    await page.getByRole('button', { name: /CLI membuat penetapan peran/ }).click()
    // Full screen on mobile and tablet, with a way back.
    await expect(page.getByRole('list', { name: 'Entri audit' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Nilai yang dibuat' })).toBeVisible()
    await page.getByRole('button', { name: 'Kembali ke log' }).click()
    await expect(page.getByRole('list', { name: 'Entri audit' })).toBeVisible()
  } else {
    await page
      .getByRole('table')
      .getByRole('button', { name: /CLI membuat penetapan peran/ })
      .click()
    await expect(page.getByRole('heading', { name: 'Nilai yang dibuat' })).toBeVisible()
    await expect(page.getByRole('table')).toBeVisible()
  }
})

test('filters the group audit log by company', async ({ page, api }) => {
  await page.goto('/group/audit')
  if (viewportWidth(page) < 1024) {
    await page.getByRole('button', { name: 'Filter' }).click()
    const sheet = page.getByRole('dialog', { name: 'Filter' })
    await sheet.getByLabel('Perusahaan').selectOption('none')
    await sheet.getByRole('button', { name: 'Terapkan' }).click()
    await expect(page.getByRole('button', { name: /Perusahaan: Tingkat grup/ })).toBeVisible()
  } else {
    await page.getByLabel('Perusahaan').selectOption('none')
  }
  await expect(page).toHaveURL(/company=none/)
  const request = api.requestsTo('GET', '/api/v1/group/audit-logs').at(-1)
  expect(request?.search).toContain('companyId=none')
})

test('says when the date range is reversed', async ({ page }) => {
  await page.goto('/group/audit?from=2026-12-02&to=2026-11-01')
  await expect(page.getByText('Tanggal mulai harus sebelum tanggal akhir.')).toBeVisible()
})
