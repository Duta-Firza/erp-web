import { expect, test } from './support/test'

test('home page renders in Indonesian by default', async ({ page }) => {
  await page.goto('/df')

  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'id')
  await expect(page).toHaveTitle('Beranda · BILO by Duta Firza')
})

test('the language choice is saved to the account and survives a reload', async ({ page }) => {
  await page.goto('/account')

  await page.getByLabel('Bahasa').selectOption('en')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'My account' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'My account' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('on the public pages, the language choice stays on this device', async ({ page, api }) => {
  api.signOut()
  await page.goto('/login')

  // The segmented control's radio is visually hidden; click its label, as a user does.
  await page.locator('label').filter({ hasText: 'English' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()
})

test('an unknown route shows the not-found page with a way home', async ({ page }) => {
  await page.goto('/this-page-does-not-exist')

  await expect(
    page.getByRole('heading', { level: 1, name: 'Halaman tidak ditemukan' }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Kembali ke Beranda' }).click()
  // `/` leads to the company picker for a user with several companies.
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Pilih perusahaan' })).toBeVisible()
})
