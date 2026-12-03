import type { Page } from '@playwright/test'
import { meFixtures } from '../src/test/fixtures'
import { dewiAccount } from '../src/test/fixtures/employees'
import { expect, test } from './support/test'

// Administration entries are listed for admins only; the read-only work locations stay with the
// company information for employees (ORG-04, ORG-05, ORG-07, PPL-03).

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

/** The sidebar (desktop) or the expanded rail (tablet). */
async function openSidebar(page: Page) {
  if (viewportWidth(page) < 1024) await page.getByRole('button', { name: 'Perluas menu' }).click()
  return page.getByRole('navigation', { name: 'Navigasi utama' })
}

test('an employee sees no administration entries, only the read-only work locations', async ({
  page,
  api,
}) => {
  api.me = api.accounts[dewiAccount.user.email] ?? null
  if (viewportWidth(page) < 768) {
    await page.goto('/df/more')
    const main = page.getByRole('main')
    await expect(main.getByRole('link', { name: /^Direktori/ })).toBeVisible()
    await expect(main.getByRole('link', { name: /^Lokasi kerja/ })).toBeVisible()
    await expect(main.getByRole('heading', { name: 'Administrasi' })).toHaveCount(0)
    await expect(main.getByRole('link', { name: /^Departemen/ })).toHaveCount(0)
  } else {
    await page.goto('/df')
    const nav = await openSidebar(page)
    await expect(nav.getByRole('link', { name: 'Lokasi kerja' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Departemen' })).toHaveCount(0)
    await expect(nav.getByRole('link', { name: 'Pengaturan', exact: true })).toHaveCount(0)
    await expect(nav.getByText('Pengaturan perusahaan')).toHaveCount(0)
  }

  // A deep link still opens the page, read-only.
  await page.goto('/df/settings/departments')
  await expect(page.getByRole('heading', { level: 1, name: 'Departemen' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Tambah departemen/ })).toHaveCount(0)
})

test('an HR admin sees the administration entries', async ({ page, api }) => {
  api.me = api.accounts[meFixtures.companyAdmin.user.email] ?? null
  if (viewportWidth(page) < 768) {
    await page.goto('/df/more')
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { name: 'Administrasi' })).toBeVisible()
    await expect(main.getByRole('link', { name: /^Pegawai/ })).toBeVisible()
    await expect(main.getByRole('link', { name: /^Departemen/ })).toBeVisible()
    await expect(main.getByRole('link', { name: /^Lokasi kerja/ })).toHaveCount(1)
  } else {
    await page.goto('/df')
    const nav = await openSidebar(page)
    await expect(nav.getByRole('link', { name: 'Pegawai' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Departemen' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Lokasi kerja' })).toHaveCount(1)
  }
})
