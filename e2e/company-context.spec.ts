import type { Page } from '@playwright/test'
import { ids, meFixtures } from '../src/test/fixtures'
import { MOCK_PASSWORD } from './support/api'
import { expect, test } from './support/test'

// ORG-03: the company in the URL, the switcher, and access to companies.

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

async function signInAs(page: Page, email: string, redirect = '/') {
  await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`)
  await page.getByLabel(/^Email/).fill(email)
  await page.getByLabel(/^Kata sandi/).fill(MOCK_PASSWORD)
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
}

async function openSwitcher(page: Page) {
  if (viewportWidth(page) < 768) {
    await page
      .getByRole('banner')
      .getByRole('button', { name: /Ganti perusahaan/ })
      .click()
  } else {
    await page
      .locator('aside')
      .getByRole('button', { name: /Ganti perusahaan/ })
      .click()
  }
}

test('a user with two companies switches between them', async ({ page, api }) => {
  api.signOut()
  await signInAs(page, meFixtures.companyAdmin.user.email, '/df18/settings/company')
  await expect(page.getByRole('heading', { level: 1, name: 'Profil perusahaan' })).toBeVisible()
  await expect(page.getByText('PT Duta Firza Delapan Belas')).toBeVisible()

  await openSwitcher(page)
  await page.getByRole('button', { name: /DF · Admin HR/ }).click()

  await expect(page).toHaveURL('/df/settings/company')
  await expect(page.getByText('PT Duta Firza', { exact: true })).toBeVisible()
  await expect(page.getByText('PT Duta Firza Delapan Belas')).toHaveCount(0)
  const companyIds = api.requestsTo('GET', '/api/v1/company').map((entry) => entry.body ?? null)
  expect(companyIds.length).toBeGreaterThanOrEqual(2)

  // The last company used is remembered for `/`.
  await page.goto('/')
  await expect(page).toHaveURL('/df')
})

test('company codes in the URL are case-insensitive', async ({ page }) => {
  await page.goto('/DF18/attendance')
  await expect(page).toHaveURL('/df18/attendance')
  await expect(page.getByRole('heading', { level: 1, name: 'Absensi' })).toBeVisible()
})

test("a direct link to another company's URL shows the no-access page", async ({ page, api }) => {
  api.signOut()
  await signInAs(page, meFixtures.companyAdmin.user.email, '/dft/attendance')

  await expect(
    page.getByRole('heading', { level: 1, name: 'Tidak ada akses ke perusahaan ini' }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Ganti perusahaan' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Pilih perusahaan' })).toBeVisible()
})

test('a newly assigned Company Admin sees the company in the switcher', async ({ page, api }) => {
  // The super admin assigns Budi, who has no company yet, as Company Admin of DF18 (ORG-02).
  await page.goto(`/group/companies/${ids.df18}?tab=admins`)
  await page.getByRole('button', { name: 'Tetapkan admin' }).click()
  const search = page.getByRole('dialog', { name: 'Tetapkan Admin Perusahaan' })
  await search.getByLabel('Cari pengguna').fill('budi')
  await search.getByRole('button', { name: /Budi Santoso/ }).click()
  await expect(
    page.getByText('Budi Santoso sekarang Admin Perusahaan Duta Firza 18.'),
  ).toBeVisible()

  // Budi signs in: his only company opens, and the switcher shows it.
  api.signOut()
  await signInAs(page, meFixtures.employee.user.email)
  await expect(page).toHaveURL('/df18')
  await openSwitcher(page)
  await expect(page.getByRole('button', { name: /DF18 · Admin Perusahaan/ })).toBeVisible()
})

test('a user without any company sees the empty state', async ({ page, api }) => {
  api.signOut()
  await signInAs(page, meFixtures.employee.user.email)

  await expect(page.getByRole('heading', { level: 1, name: 'Belum ada perusahaan' })).toBeVisible()
})
