import { expect, test } from './support/test'

test.describe('Kebijakan privasi (OPS-05)', () => {
  test('is linked from the login page and readable without a session', async ({ page, api }) => {
    api.signOut()
    await page.goto('/login')
    await page.getByRole('link', { name: 'Kebijakan privasi' }).click()

    await expect(page).toHaveURL(/\/privacy$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Kebijakan privasi' })).toBeVisible()
    await expect(page.getByText(/^Versi 2026-12 · Berlaku sejak 8 Desember 2026$/)).toBeVisible()
    await expect(page).toHaveTitle('Kebijakan privasi · BILO by Duta Firza')

    // The contents jump to a section.
    await page
      .getByRole('navigation', { name: 'Daftar isi' })
      .getByRole('link', { name: /Berapa lama disimpan/ })
      .click()
    await expect(page).toHaveURL(/\/privacy#retention$/)
    await expect(
      page.getByRole('heading', { level: 2, name: '5. Berapa lama disimpan' }),
    ).toBeInViewport()
  })

  test('switches to English', async ({ page, api }) => {
    api.signOut()
    await page.goto('/privacy')
    await expect(page.getByText(/Berlaku sejak/)).toBeVisible()
    await page.getByText('English').click()

    await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible()
    await expect(
      page.getByRole('heading', { level: 2, name: '7. Third parties and transfers abroad' }),
    ).toBeVisible()
  })

  test('is linked from Akun saya, signed in', async ({ page }) => {
    await page.goto('/account')
    await page.getByRole('link', { name: /Kebijakan privasi/ }).click()

    await expect(page.getByRole('heading', { level: 1, name: 'Kebijakan privasi' })).toBeVisible()
    await expect(page.getByText(/Berlaku sejak/)).toBeVisible()
    // Outside the signed-in shell, with the way back to the app.
    await expect(page.getByRole('navigation', { name: 'Navigasi utama' })).toHaveCount(0)
    await page.getByRole('link', { name: 'BILO by Duta Firza' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Pilih perusahaan' })).toBeVisible()
  })
})
