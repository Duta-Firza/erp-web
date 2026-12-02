import type { Page } from '@playwright/test'
import { meFixtures } from '../src/test/fixtures'
import { MOCK_PASSWORD } from './support/api'
import { expect, test } from './support/test'

// IAM-05: company access, managed by a Company Admin.

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

async function signInAs(page: Page, email: string, redirect: string) {
  await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`)
  await page.getByLabel(/^Email/).fill(email)
  await page.getByLabel(/^Kata sandi/).fill(MOCK_PASSWORD)
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
}

async function openRoles(page: Page, name: string) {
  if (viewportWidth(page) >= 1024) {
    await page.getByRole('button', { name: `Atur peran ${name}` }).click()
  } else {
    await page
      .getByRole('list', { name: 'Orang dengan peran' })
      .getByRole('button', { name: new RegExp(name) })
      .click()
  }
  return page.getByRole('dialog', { name: `Peran ${name}` })
}

test('a Company Admin grants a role, and the member sees it after a refresh', async ({
  page,
  api,
}) => {
  // Rina is HR Admin of DF18: she can see the access page but not change it.
  api.signOut()
  await signInAs(page, meFixtures.member.user.email, '/df18/settings/access')
  await expect(page.getByText('Anda dapat melihat siapa memegang peran')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tambah peran' })).toHaveCount(0)

  // Siti, Company Admin of DF18, gives Rina the Company Admin role too.
  api.signOut()
  await signInAs(page, meFixtures.companyAdmin.user.email, '/df18/settings/access')
  const sheet = await openRoles(page, 'Rina Wulandari')
  await sheet.getByRole('button', { name: 'Tambahkan peran Admin Perusahaan' }).click()
  await expect(page.getByText('Rina Wulandari sekarang Admin Perusahaan.')).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Cabut peran Admin Perusahaan' })).toBeVisible()

  // Rina signs in again: she can now manage roles.
  api.signOut()
  await signInAs(page, meFixtures.member.user.email, '/df18/settings/access')
  await expect(page.getByRole('heading', { level: 1, name: 'Akses perusahaan' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tambah peran' })).toBeVisible()
  await expect(page.getByText('Anda dapat melihat siapa memegang peran')).toHaveCount(0)
})

test('the last Company Admin cannot remove their own role', async ({ page, api }) => {
  api.signOut()
  await signInAs(page, meFixtures.companyAdmin.user.email, '/df18/settings/access')
  const sheet = await openRoles(page, 'Siti Rahma')
  await sheet.getByRole('button', { name: 'Cabut peran Admin Perusahaan' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cabut' }).click()

  await expect(
    page.getByText(
      'Admin Perusahaan terakhir tidak dapat dicabut. Tambahkan admin lain terlebih dahulu.',
    ),
  ).toBeVisible()
})

test('a Company Admin filters the people by role', async ({ page, api }) => {
  api.signOut()
  await signInAs(page, meFixtures.companyAdmin.user.email, '/df18/settings/access')
  await expect(page.getByRole('heading', { level: 1, name: 'Akses perusahaan' })).toBeVisible()
  if (viewportWidth(page) >= 1024) {
    await page.getByLabel('Peran', { exact: true }).selectOption('hr_admin')
  } else {
    await page.getByRole('button', { name: 'Filter' }).click()
    const filters = page.getByRole('dialog', { name: 'Filter' })
    await filters.locator('label').filter({ hasText: 'Admin HR' }).click()
    await filters.getByRole('button', { name: 'Terapkan' }).click()
  }
  await expect(page).toHaveURL(/role=hr_admin/)
  const main = page.getByRole('main')
  await expect(main.getByText('Rina Wulandari')).toBeVisible()
  // Siti is signed in, so her name stays in the user menu; the list no longer shows her.
  await expect(main.getByText(/Siti Rahma/)).toHaveCount(0)
})
