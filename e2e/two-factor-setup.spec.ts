import type { Page } from '@playwright/test'
import { userFixtures } from '../src/test/fixtures'
import { MOCK_PASSWORD } from './support/api'
import { MOCK_TOTP_CODE, MOCK_TOTP_SECRET } from './support/mock-mfa'
import { expect, test } from './support/test'

const RESTRICTED = { enabled: false, required: true, setupRequired: true }

/** The four setup steps, from the app to the recovery codes, then "Selesai". */
async function completeSetup(page: Page) {
  await expect(page.getByText(/Google Authenticator, Microsoft Authenticator/)).toBeVisible()
  await page.getByRole('button', { name: 'Lanjut' }).click()

  await expect(page.getByRole('img', { name: 'Kode QR untuk aplikasi autentikator' })).toBeVisible()
  await expect(page.getByText(MOCK_TOTP_SECRET)).toBeVisible()
  await page.getByRole('button', { name: 'Lanjut' }).click()

  await page.getByLabel(/^Kode verifikasi/).pressSequentially(MOCK_TOTP_CODE)
  const codes = page.getByRole('list', { name: 'Kode pemulihan' })
  await expect(codes.getByRole('listitem')).toHaveCount(10)

  // "Unduh (.txt)" builds the file in the browser.
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Unduh (.txt)' }).click()
  expect((await download).suggestedFilename()).toBe('recovery-codes.txt')

  await page.getByRole('checkbox', { name: 'Saya sudah menyimpan kode ini' }).check()
  await page.getByRole('button', { name: 'Selesai' }).click()
}

test.describe('forced two-factor setup (OPS-05)', () => {
  test('a deep link waits for the setup, then opens', async ({ page, api }) => {
    if (api.me) api.me = { ...api.me, mfa: RESTRICTED }
    await page.goto('/df/attendance')

    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Amankan akunmu dengan verifikasi dua langkah',
      }),
    ).toBeVisible()
    await expect(page).toHaveURL(/\/two-factor-setup\?redirect=%2Fdf%2Fattendance$/)
    await expect(
      page.getByText(
        'Karena kamu punya akses admin, akunmu wajib memakai verifikasi dua langkah.',
        {
          exact: false,
        },
      ),
    ).toBeVisible()

    await completeSetup(page)
    await expect(page.getByRole('heading', { level: 1, name: 'Absensi' })).toBeVisible()
    await expect(page.getByText('Sip! Verifikasi dua langkah sudah aktif.')).toBeVisible()
  })

  test('asks for the password first when the sign-in is not recent', async ({ page, api }) => {
    if (api.me) api.me = { ...api.me, mfa: RESTRICTED }
    api.mfaReauthRequired = true
    await page.goto('/two-factor-setup')

    await page.getByLabel(/^Kata sandi saat ini/).fill('salah')
    await page.getByRole('button', { name: 'Lanjut' }).click()
    await expect(page.getByText('Kata sandi saat ini salah.')).toBeVisible()
    await page.getByLabel(/^Kata sandi saat ini/).fill(MOCK_PASSWORD)
    await page.getByRole('button', { name: 'Lanjut' }).click()
    await expect(
      page.getByRole('img', { name: 'Kode QR untuk aplikasi autentikator' }),
    ).toBeVisible()
  })

  test('"Keluar" signs out from the setup', async ({ page, api }) => {
    if (api.me) api.me = { ...api.me, mfa: RESTRICTED }
    await page.goto('/two-factor-setup')
    await page.getByRole('button', { name: 'Keluar' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Keluar' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
  })
})

test.describe('Keamanan (OPS-05)', () => {
  test('an employee turns 2FA on, makes new codes and turns it off', async ({ page, api }) => {
    api.me = api.accounts['dewi@example.test'] ?? null
    await page.goto('/account/security')
    await expect(page.getByRole('heading', { level: 1, name: 'Keamanan' })).toBeVisible()
    await expect(page.getByText('Belum aktif')).toBeVisible()

    await page.getByRole('link', { name: 'Aktifkan' }).click()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Aktifkan verifikasi dua langkah' }),
    ).toBeVisible()
    await completeSetup(page)

    await expect(page.getByRole('heading', { level: 1, name: 'Keamanan' })).toBeVisible()
    await expect(page.getByText(/^Aktif sejak/)).toBeVisible()
    await expect(page.getByText(/10 tersisa/)).toBeVisible()

    // New codes, with the password because the sign-in is not recent any more.
    api.mfaReauthRequired = true
    await page.reload()
    await page.getByRole('button', { name: 'Buat ulang kode pemulihan' }).click()
    const regenerate = page.getByRole('dialog', { name: 'Buat ulang kode pemulihan?' })
    await regenerate.getByLabel(/^Kata sandi saat ini/).fill(MOCK_PASSWORD)
    await regenerate.getByRole('button', { name: 'Buat ulang' }).click()
    const codes = page.getByRole('dialog', { name: 'Kode pemulihan baru' })
    await expect(codes.getByRole('listitem')).toHaveCount(10)
    await codes.getByRole('button', { name: 'Selesai' }).click()

    await page.getByRole('button', { name: 'Nonaktifkan' }).click()
    const disable = page.getByRole('dialog', { name: 'Nonaktifkan verifikasi dua langkah?' })
    await disable.getByLabel(/^Kata sandi saat ini/).fill(MOCK_PASSWORD)
    await disable.getByRole('button', { name: 'Nonaktifkan' }).click()
    await expect(page.getByText('Verifikasi dua langkah sudah dinonaktifkan.')).toBeVisible()
    await expect(page.getByText('Belum aktif')).toBeVisible()
  })

  test('an admin sees it required, with no way to turn it off', async ({ page }) => {
    await page.goto('/account/security')
    await expect(page.getByText('Wajib untuk peranmu')).toBeVisible()
    await expect(page.getByText(/^Aktif sejak/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Nonaktifkan' })).toHaveCount(0)
    // It is a section of "Akun saya".
    await expect(page.getByRole('link', { name: 'Kata sandi' }).first()).toBeVisible()
  })
})

test.describe('group 2FA (OPS-05)', () => {
  test('a Group Super Admin resets a user’s 2FA with a reason', async ({ page, api }) => {
    const siti = userFixtures.companyAdmin
    await page.goto(`/group/users/${siti.id}`)
    await expect(page.getByRole('heading', { level: 1, name: siti.fullName })).toBeVisible()
    await expect(page.getByText('Verifikasi dua langkah')).toBeVisible()

    const manage = page.getByRole('button', { name: 'Kelola' })
    if (await manage.isVisible()) await manage.click()
    await page.getByRole('button', { name: 'Reset 2FA' }).click()
    const sheet = page.getByRole('dialog', {
      name: `Reset verifikasi dua langkah ${siti.fullName}?`,
    })
    await sheet.getByLabel(/^Alasan/).fill('HP hilang, kode pemulihan juga hilang')
    await sheet.getByRole('button', { name: 'Reset 2FA' }).click()

    await expect(
      page.getByText(`Verifikasi dua langkah ${siti.fullName} sudah direset.`),
    ).toBeVisible()
    await expect(page.getByText('Wajib, belum diatur')).toBeVisible()
    expect(api.mfaResets).toEqual([
      { userId: siti.id, reason: 'HP hilang, kode pemulihan juga hilang' },
    ])
  })

  test('the user list filters the admins who still have to set it up', async ({ page, api }) => {
    api.users = api.users.map((user) =>
      user.id === userFixtures.member.id ? { ...user, mfa: 'required_missing' } : user,
    )
    await page.goto('/group/users?mfa=required_missing')
    await expect(page.getByText(userFixtures.member.fullName).first()).toBeVisible()
    await expect(page.getByText(userFixtures.companyAdmin.fullName)).toHaveCount(0)
    expect(api.requestsTo('GET', '/api/v1/group/users').at(-1)?.search).toContain(
      'mfa=required_missing',
    )
  })
})
