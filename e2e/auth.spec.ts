import type { Page } from '@playwright/test'
import { MOCK_PASSWORD, problemResponse } from './support/api'
import { expect, test } from './support/test'

// IAM-01: sign in, stay signed in, sign out, deep links and session expiry.

async function signIn(page: Page, email: string, password = MOCK_PASSWORD) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel(/^Kata sandi/).fill(password)
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
}

function viewportWidth(page: Page): number {
  return page.viewportSize()?.width ?? 0
}

test('signs in, stays signed in after a reload, and signs out', async ({ page, api }) => {
  api.signOut()
  await page.goto('/df')
  await expect(page).toHaveURL('/login?redirect=%2Fdf')
  await expect(page.getByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()

  await signIn(page, 'admin@example.test')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()
  await expect(page).toHaveURL('/df')

  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()

  if (viewportWidth(page) < 768) {
    // Mobile: "Keluar" lives in the More tab.
    await page
      .getByRole('navigation', { name: 'Navigasi utama' })
      .getByRole('link', { name: 'Lainnya' })
      .click()
    await page.getByRole('button', { name: 'Keluar' }).click()
  } else {
    // Tablet and desktop: the user menu at the bottom of the rail or sidebar.
    if (viewportWidth(page) < 1024) await page.getByRole('button', { name: 'Menu akun' }).click()
    else
      await page
        .locator('aside')
        .getByRole('button', { name: /Admin Grup/ })
        .click()
    await page.getByRole('menuitem', { name: 'Keluar' }).click()
  }
  const confirm = page.getByRole('alertdialog', { name: 'Keluar dari BILO?' })
  await expect(confirm).toBeVisible()
  await confirm.getByRole('button', { name: 'Keluar' }).click()

  await expect(page).toHaveURL('/login')
  await expect(page.getByText('Kamu sudah keluar. Sampai jumpa lagi!')).toBeVisible()
  expect(api.requestsTo('POST', '/api/v1/auth/logout')).toHaveLength(1)

  // The old session is gone: the app asks to sign in again.
  await page.goto('/df/more')
  await expect(page).toHaveURL('/login?redirect=%2Fdf%2Fmore')
})

test('a deep link opens the requested page after signing in', async ({ page, api }) => {
  api.signOut()
  await page.goto('/df18/requests')
  await expect(page).toHaveURL('/login?redirect=%2Fdf18%2Frequests')

  await signIn(page, 'Admin@Example.test')

  await expect(page).toHaveURL('/df18/requests')
  await expect(page.getByRole('heading', { level: 1, name: 'Pengajuan' })).toBeVisible()
})

test('never redirects to another origin after signing in', async ({ page, api }) => {
  api.signOut()
  await page.goto('/login?redirect=https%3A%2F%2Fevil.example%2F')

  await signIn(page, 'admin@example.test')

  // `/`: the company picker, since the super admin has several companies.
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Pilih perusahaan' })).toBeVisible()
})

test('shows the reason when signing in fails', async ({ page, api }) => {
  api.signOut()
  await page.goto('/login')

  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await expect(page.getByText('Masukkan emailmu.')).toBeVisible()

  await signIn(page, 'admin@example.test', 'salah')
  await expect(page.getByRole('alert')).toHaveText(
    'Email atau kata sandi tidak cocok. Periksa lagi, ya.',
  )

  api.on('POST', '/api/v1/auth/login', () =>
    problemResponse(429, 'TOO_MANY_ATTEMPTS', { 'Retry-After': '900' }),
  )
  await signIn(page, 'admin@example.test', 'salah')
  await expect(page.getByRole('alert')).toContainText('Coba lagi setelah pukul')
})

test('ends an expired session with a toast and a way back', async ({ page, api }) => {
  // Freeze the clock so the cached /me can be made stale on demand.
  const start = new Date('2026-12-02T01:00:00Z')
  await page.clock.setFixedTime(start)
  await page.goto('/df/more')
  await expect(page.getByRole('heading', { level: 1, name: 'Lainnya' })).toBeVisible()

  api.signOut()
  await page.clock.setFixedTime(new Date(start.getTime() + 5 * 60_000))
  // Coming back to the tab refetches /me, which now answers 401.
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true })),
  )

  await expect(
    page.getByText('Sesimu sudah berakhir. Masuk lagi untuk melanjutkan, ya.'),
  ).toBeVisible()
  await expect(page).toHaveURL('/login?redirect=%2Fdf%2Fmore')

  await signIn(page, 'admin@example.test')
  await expect(page).toHaveURL('/df/more')
})

test('a signed-in user who opens the login page goes straight to the app', async ({ page }) => {
  await page.goto('/login?redirect=%2Fdf')
  await expect(page).toHaveURL('/df')
  await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible()
})

test('the login page fits a 360px screen with the keyboard open', async ({ page, api }) => {
  test.skip(viewportWidth(page) >= 768, 'mobile only')
  api.signOut()
  // Roughly what is left of a 780px-tall phone screen with the on-screen keyboard open.
  await page.setViewportSize({ width: 360, height: 420 })
  await page.goto('/login')
  await page.getByLabel('Email').focus()

  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(scrollWidth).toBeLessThanOrEqual(360)
  await page.getByLabel(/^Kata sandi/).focus()
  await expect(page.getByLabel(/^Kata sandi/)).toBeInViewport()
  await page.getByRole('button', { name: 'Masuk', exact: true }).scrollIntoViewIfNeeded()
  await expect(page.getByRole('button', { name: 'Masuk', exact: true })).toBeInViewport()
})
