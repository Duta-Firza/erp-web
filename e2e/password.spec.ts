import type { Page } from '@playwright/test'
import { MOCK_PASSWORD } from './support/api'
import { expectNoHorizontalOverflow } from './support/overflow'
import { expect, test } from './support/test'

// IAM-02: forgot password → email link → reset → sign in; change password; responsive checks.

const NEW_PASSWORD = 'kopi-pagi-2026'

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel(/^Kata sandi/).fill(password)
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
}

test('a user resets a forgotten password from the email link and signs in', async ({
  page,
  api,
}) => {
  api.signOut()
  await page.goto('/login')
  await page.getByRole('link', { name: 'Lupa kata sandi?' }).click()
  await expect(page).toHaveURL('/forgot-password')
  await expect(page.getByRole('heading', { level: 1, name: 'Lupa kata sandi' })).toBeVisible()

  await page.getByLabel(/^Email/).fill('Admin@Example.test ')
  await page.getByRole('button', { name: 'Kirim tautan' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Cek emailmu, ya' })).toContainText(
    'Kalau Admin@Example.test terdaftar',
  )
  // Sent trimmed; the API matches the email case-insensitively.
  expect(api.requestsTo('POST', '/api/v1/auth/password-reset/request')[0]?.body).toEqual({
    email: 'Admin@Example.test',
  })

  // The link from the email: the token travels in the fragment, and the page removes it.
  const link = api.outbox.at(-1)?.link ?? ''
  expect(link).toMatch(/^\/reset-password#token=/)
  await page.goto(link)
  await expect(page.getByRole('heading', { level: 1, name: 'Atur ulang kata sandi' })).toBeVisible()
  await expect(page).toHaveURL('/reset-password')
  expect(await page.evaluate(() => window.location.hash)).toBe('')

  // The checklist follows the typing; mismatches are caught before submitting.
  const rules = page.getByRole('list', { name: 'Syarat kata sandi' })
  await page.getByLabel(/^Kata sandi baru/).fill('pendek')
  await expect(rules.getByRole('listitem').first()).toHaveAttribute('data-state', 'unmet')
  await page.getByLabel(/^Kata sandi baru/).fill(NEW_PASSWORD)
  await expect(rules.getByRole('listitem').first()).toHaveAttribute('data-state', 'met')
  await page.getByLabel(/^Ulangi kata sandi baru/).fill('kopi-sore-2026')
  await page.getByRole('button', { name: 'Simpan kata sandi' }).click()
  await expect(page.getByText('Kedua kata sandi tidak sama.')).toBeVisible()
  expect(api.requestsTo('POST', '/api/v1/auth/password-reset/confirm')).toHaveLength(0)

  // A common password is refused by the API, at the field.
  await page.getByLabel(/^Kata sandi baru/).fill('password123')
  await page.getByLabel(/^Ulangi kata sandi baru/).fill('password123')
  await page.getByRole('button', { name: 'Simpan kata sandi' }).click()
  await expect(page.getByText('Kata sandi ini terlalu umum. Pilih kata sandi lain.')).toBeVisible()

  await page.getByLabel(/^Kata sandi baru/).fill(NEW_PASSWORD)
  await page.getByLabel(/^Ulangi kata sandi baru/).fill(NEW_PASSWORD)
  await page.getByRole('button', { name: 'Simpan kata sandi' }).click()

  await expect(page).toHaveURL('/login?notice=password-reset')
  await expect(page.getByRole('status').filter({ hasText: 'sudah diatur ulang' })).toBeVisible()
  expect(api.requestsTo('POST', '/api/v1/auth/password-reset/confirm').at(-1)?.body).toEqual({
    token: 'reset-token-1',
    newPassword: NEW_PASSWORD,
  })

  // The old password no longer works; the new one does.
  await signIn(page, 'admin@example.test', MOCK_PASSWORD)
  await expect(page.getByRole('alert')).toContainText(
    'Email atau kata sandi tidak cocok. Periksa lagi, ya.',
  )
  await signIn(page, 'admin@example.test', NEW_PASSWORD)
  await expect(page.getByRole('heading', { level: 1, name: 'Pilih perusahaan' })).toBeVisible()
})

test('the forgot-password answer is the same for an unknown email', async ({ page, api }) => {
  api.signOut()
  await page.goto('/forgot-password')
  await page.getByLabel(/^Email/).fill('nobody@example.test')
  await page.getByRole('button', { name: 'Kirim tautan' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Cek emailmu, ya' })).toBeVisible()
  expect(api.outbox).toHaveLength(0)

  // "Use another email" brings the form back.
  await page.getByRole('button', { name: 'Gunakan email lain' }).click()
  await expect(page.getByLabel(/^Email/)).toBeFocused()
})

test('an expired or used reset link asks for a new one', async ({ page, api }) => {
  api.signOut()
  await page.goto('/reset-password#token=expired-token')
  await expect(page).toHaveURL('/reset-password')
  await page.getByLabel(/^Kata sandi baru/).fill(NEW_PASSWORD)
  await page.getByLabel(/^Ulangi kata sandi baru/).fill(NEW_PASSWORD)
  await page.getByRole('button', { name: 'Simpan kata sandi' }).click()

  await expect(page.getByRole('alert')).toContainText('Tautan tidak berlaku')
  await page.getByRole('link', { name: 'Minta tautan baru' }).click()
  await expect(page).toHaveURL('/forgot-password')
})

test('a reset page without a token explains how to get one', async ({ page, api }) => {
  api.signOut()
  await page.goto('/reset-password')
  await expect(page.getByRole('alert')).toContainText('Tautan tidak lengkap')
  await expect(page.getByLabel(/^Kata sandi baru/)).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Minta tautan baru' })).toBeVisible()
})

test('a signed-in user changes their password', async ({ page, api }) => {
  await page.goto('/df/more')
  if (viewportWidth(page) < 768) {
    await page.getByRole('link', { name: /^Kata sandi/ }).click()
  } else {
    if (viewportWidth(page) < 1024) await page.getByRole('button', { name: 'Menu akun' }).click()
    else
      await page
        .locator('aside')
        .getByRole('button', { name: /Admin Grup/ })
        .click()
    await page.getByRole('menuitem', { name: 'Kata sandi' }).click()
  }
  await expect(page).toHaveURL('/account/password')
  await expect(page.getByRole('heading', { level: 1, name: 'Ubah kata sandi' })).toBeVisible()
  if (viewportWidth(page) < 768) {
    // Mobile: Save is sticky above the tab bar.
    await expect(page.getByRole('button', { name: 'Simpan' })).toBeInViewport()
  }

  // The email cannot be the password: the checklist and the form both say so.
  await page.getByLabel(/^Kata sandi saat ini/).fill('salah-sekali')
  await page.getByLabel(/^Kata sandi baru/).fill('admin@example.test')
  await expect(
    page
      .getByRole('list', { name: 'Syarat kata sandi' })
      .getByRole('listitem')
      .filter({ hasText: 'Tidak sama dengan alamat email' }),
  ).toHaveAttribute('data-state', 'unmet')
  await page.getByLabel(/^Ulangi kata sandi baru/).fill('admin@example.test')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(
    page.getByText('Kata sandi tidak boleh sama dengan alamat email.').first(),
  ).toBeVisible()

  // A wrong current password is shown at that field.
  await page.getByLabel(/^Kata sandi baru/).fill(NEW_PASSWORD)
  await page.getByLabel(/^Ulangi kata sandi baru/).fill(NEW_PASSWORD)
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Kata sandi saat ini salah.')).toBeVisible()
  await expect(page.getByLabel(/^Kata sandi saat ini/)).toBeFocused()

  await page.getByLabel(/^Kata sandi saat ini/).fill(MOCK_PASSWORD)
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Sip, kata sandimu sudah diubah.')).toBeVisible()
  await expect(page).toHaveURL('/df/more')
  expect(api.requestsTo('POST', '/api/v1/me/password').at(-1)?.body).toEqual({
    currentPassword: MOCK_PASSWORD,
    newPassword: NEW_PASSWORD,
  })
})

test('the reset form stays usable at 360 px with the keyboard open', async ({ page, api }) => {
  test.skip(viewportWidth(page) !== 360, 'Phone layout only')
  api.signOut()
  // About 420 px of the 780 px height is left above an on-screen keyboard.
  await page.setViewportSize({ width: 360, height: 360 })
  await page.goto('/reset-password#token=keyboard-token')
  const password = page.getByLabel(/^Kata sandi baru/)
  await password.focus()
  await expect(password).toBeInViewport()
  await page.keyboard.type(NEW_PASSWORD)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  const confirm = page.getByLabel(/^Ulangi kata sandi baru/)
  await expect(confirm).toBeFocused()
  await expect(confirm).toBeInViewport()
  const submit = page.getByRole('button', { name: 'Simpan kata sandi' })
  await submit.scrollIntoViewIfNeeded()
  await expect(submit).toBeInViewport()
  await expectNoHorizontalOverflow(page)
})
