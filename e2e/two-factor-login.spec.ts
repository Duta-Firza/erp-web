import type { Page } from '@playwright/test'
import { MOCK_PASSWORD } from './support/api'
import { MOCK_TOTP_CODE, mockRecoveryCodes } from './support/mock-mfa'
import { expect, test } from './support/test'

const ADMIN = 'admin@example.test'

async function passwordStep(page: Page, email = ADMIN) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel(/^Kata sandi/).fill(MOCK_PASSWORD)
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await expect(
    page.getByRole('heading', { level: 1, name: 'Verifikasi dua langkah' }),
  ).toBeVisible()
}

test.describe('sign-in with two-factor authentication (OPS-05)', () => {
  test.beforeEach(({ api }) => {
    api.signOut()
    api.mfaLogins.set(ADMIN, { recoveryCodes: mockRecoveryCodes() })
  })

  test('asks for the code after the password and opens the app', async ({ page }) => {
    await page.goto('/df/attendance')
    await passwordStep(page)

    const code = page.getByLabel(/^Kode verifikasi/)
    await expect(code).toBeFocused()
    await expect(code).toHaveAttribute('autocomplete', 'one-time-code')
    // Sends itself at the sixth digit.
    await code.pressSequentially(MOCK_TOTP_CODE)
    await expect(page.getByRole('heading', { level: 1, name: 'Absensi' })).toBeVisible()
    await expect(page).toHaveURL('/df/attendance')
  })

  test('counts the wrong codes, and "Kembali" returns to the password', async ({ page }) => {
    await page.goto('/login')
    await passwordStep(page)

    await page.getByLabel(/^Kode verifikasi/).fill('111111')
    await expect(page.getByText('Kodenya belum cocok. Sisa 4 percobaan.')).toBeVisible()

    await page.getByRole('button', { name: 'Kembali' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
    await expect(page.getByLabel('Email')).toHaveValue(ADMIN)
    await expect(page.getByLabel(/^Kata sandi/)).toHaveValue('')
  })

  test('signs in with a recovery code and suggests new ones when few are left', async ({
    page,
    api,
  }) => {
    api.mfaLogins.set(ADMIN, { recoveryCodes: mockRecoveryCodes().slice(0, 3) })
    await page.goto('/login')
    await passwordStep(page)

    await page.getByRole('button', { name: 'Pakai kode pemulihan' }).click()
    await expect(
      page.getByText('Masukkan salah satu kode pemulihan yang kamu simpan.'),
    ).toBeVisible()
    // Lower case, without the hyphen: normalized like the API does.
    await page.getByLabel(/^Kode pemulihan/).fill('k0ab2cd0ef')
    await page.getByRole('button', { name: 'Verifikasi', exact: true }).click()

    await expect(page.getByText('Kode pemulihan sudah terpakai. Sisa 2 kode.')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Pilih perusahaan' })).toBeVisible()
  })

  test('shows the lock with its minutes', async ({ page, api }) => {
    await page.goto('/login')
    await passwordStep(page)
    api.mfaLocked = true

    await page.getByLabel(/^Kode verifikasi/).fill(MOCK_TOTP_CODE)
    await expect(page.getByRole('alert')).toHaveText(
      'Terlalu banyak percobaan. Coba lagi dalam 15 menit, ya.',
    )
  })

  test('goes back to the password when the challenge ended', async ({ page, api }) => {
    await page.goto('/login')
    await passwordStep(page)
    api.mfaChallenge = null

    await page.getByLabel(/^Kode verifikasi/).fill(MOCK_TOTP_CODE)
    await expect(page.getByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
    await expect(
      page.getByText('Waktu verifikasi habis. Masukkan kata sandimu lagi, ya.'),
    ).toBeVisible()
  })
})
