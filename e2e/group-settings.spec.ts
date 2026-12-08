import type { Page } from '@playwright/test'
import { meFixtures } from '../src/test/fixtures'
import { MOCK_PASSWORD } from './support/api'
import { expect, test } from './support/test'

// ORG-01: the group area and the group settings page.

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

async function signOut(page: Page) {
  if (viewportWidth(page) < 768) {
    await page.getByRole('banner').getByRole('button', { name: 'Menu akun' }).click()
  } else if (viewportWidth(page) < 1024) {
    await page.locator('aside').getByRole('button', { name: 'Menu akun' }).click()
  } else {
    await page
      .locator('aside')
      .getByRole('button', { name: /Admin Grup/ })
      .click()
  }
  await page.getByRole('menuitem', { name: 'Keluar' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Keluar' }).click()
  await expect(page).toHaveURL('/login')
}

test('a super admin renames the group and sees the new name on the login page', async ({
  page,
  api,
}) => {
  await page.goto('/group/settings')
  const name = page.getByLabel(/^Nama grup/)
  await expect(name).toHaveValue('Duta Firza Group')

  await name.fill('Duta Firza Holding')
  await page.getByLabel(/^Zona waktu bawaan/).selectOption('Asia/Makassar')
  await page.getByRole('button', { name: 'Simpan' }).click()

  await expect(page.getByText('Sip, pengaturan grup sudah disimpan.')).toBeVisible()
  const patches = api.requestsTo('PATCH', '/api/v1/group/settings')
  expect(patches.map((entry) => entry.body)).toEqual([
    { name: 'Duta Firza Holding', defaultTimezone: 'Asia/Makassar' },
  ])

  await signOut(page)
  await expect(page.getByText('Duta Firza Holding')).toBeVisible()
  await expect(page.getByText('DF', { exact: true })).toBeVisible()
})

test('the group language becomes the login page language', async ({ page, api }) => {
  api.signOut()
  api.groupSettings = { ...api.groupSettings, defaultLocale: 'en' }
  await page.goto('/login')

  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()
})

test('the group area is reachable from the app and has a way back', async ({ page }) => {
  if (viewportWidth(page) < 768) {
    await page.goto('/df/more')
    await page
      .getByRole('main')
      .getByRole('link', { name: /Kelola grup/ })
      .click()
  } else {
    await page.goto('/df')
    await page.locator('aside').getByRole('link', { name: 'Kelola grup' }).click()
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Perusahaan' })).toBeVisible()

  // Phones reach the way back through "Lainnya" (four or five tabs); the sidebar lists it.
  if (viewportWidth(page) < 768) {
    await page
      .getByRole('navigation', { name: 'Navigasi utama' })
      .getByRole('link', { name: 'Lainnya' })
      .click()
    await page
      .getByRole('main')
      .getByRole('link', { name: /^Aplikasi/ })
      .click()
  } else {
    await page
      .getByRole('navigation', { name: 'Navigasi utama' })
      .getByRole('link', { name: 'Aplikasi' })
      .click()
  }
  // Back to the company used last on this device.
  await expect(page).toHaveURL('/df')
})

test('a company admin cannot open the group area', async ({ page, api }) => {
  api.signOut()
  await page.goto('/login?redirect=%2Fgroup%2Fsettings')
  await page.getByLabel(/^Email/).fill(meFixtures.companyAdmin.user.email)
  await page.getByLabel(/^Kata sandi/).fill(MOCK_PASSWORD)
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()

  await expect(page.getByText('Tidak ada akses')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Kembali ke aplikasi' })).toBeVisible()
})
